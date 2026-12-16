import bpy
import os
import math
from mathutils import Vector

ROOT = os.getcwd()
RAW_DIR = os.path.join(ROOT, "scripts", "raw_meshy")
OUT_DIR = os.path.join(ROOT, "public", "models")
os.makedirs(OUT_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_pbr_mat(name, hex_rgb, roughness=0.42, metallic=0.05, emission=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    r = ((hex_rgb >> 16) & 255) / 255.0
    g = ((hex_rgb >> 8) & 255) / 255.0
    b = (hex_rgb & 255) / 255.0
    # Convert sRGB to linear approx
    lin = (pow(r, 2.2), pow(g, 2.2), pow(b, 2.2), 1.0)
    bsdf.inputs["Base Color"].default_value = lin
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if emission > 0 and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = lin
        bsdf.inputs["Emission Strength"].default_value = emission
    return mat


def add_part(prim, name, loc, scale, mat, rot=(0, 0, 0), subdiv=1):
    if prim == "sphere":
        bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=14, radius=0.5, location=loc, rotation=rot)
    elif prim == "cube":
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
        bev = bpy.context.active_object.modifiers.new("Bevel", 'BEVEL')
        bev.width = 0.14
        bev.segments = 3
    elif prim == "cyl":
        bpy.ops.mesh.primitive_cylinder_add(vertices=18, radius=0.5, depth=1.0, location=loc, rotation=rot)
    elif prim == "torus":
        bpy.ops.mesh.primitive_torus_add(major_radius=0.22, minor_radius=0.045, location=loc, rotation=rot)

    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)

    if subdiv > 0 and prim in ("cube", "sphere"):
        mod = obj.modifiers.new("Subsurf", 'SUBSURF')
        mod.levels = subdiv
        mod.render_levels = subdiv

    for m in list(obj.modifiers):
        try:
            bpy.ops.object.modifier_apply(modifier=m.name)
        except Exception:
            pass

    for poly in obj.data.polygons:
        poly.use_smooth = True

    if obj.data.materials:
        obj.data.materials[0] = mat
    else:
        obj.data.materials.append(mat)
    return obj


def smart_uv_and_normalize(root_empty, target_height=1.18):
    meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    bpy.ops.object.select_all(action='DESELECT')
    for o in meshes:
        bpy.context.view_layer.objects.active = o
        o.select_set(True)
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.02)
        bpy.ops.object.mode_set(mode='OBJECT')
        o.select_set(False)

    # Compute world bounds and align bottom pivot to Z=0 (which maps to Y=0 in glTF)
    min_z = min((o.matrix_world @ Vector(c)).z for o in meshes for c in o.bound_box)
    max_z = max((o.matrix_world @ Vector(c)).z for o in meshes for c in o.bound_box)
    h = max(0.01, max_z - min_z)
    scale_f = target_height / h

    for o in meshes:
        if o.parent is None:
            o.location.z -= min_z
            o.parent = root_empty
    root_empty.scale = (scale_f, scale_f, scale_f)
    bpy.context.view_layer.objects.active = root_empty
    root_empty.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)


def build_stylized_character(key, cfg):
    clear_scene()
    raw_path = os.path.join(RAW_DIR, f"{key}.glb")
    root = bpy.data.objects.new("CharacterRoot", None)
    bpy.context.collection.objects.link(root)

    if os.path.exists(raw_path):
        bpy.ops.import_scene.gltf(filepath=raw_path)
        smart_uv_and_normalize(root, cfg["height"])
    else:
        m_body = make_pbr_mat(f"{key}_body", cfg["body"], roughness=0.48)
        m_skin = make_pbr_mat(f"{key}_skin", cfg["skin"], roughness=0.38)
        m_sub = make_pbr_mat(f"{key}_sub", cfg["sub"], roughness=0.35)
        m_dark = make_pbr_mat(f"{key}_dark", 0x111827, roughness=0.25)
        m_shoe = make_pbr_mat(f"{key}_shoe", 0x1E293B, roughness=0.5)
        m_white = make_pbr_mat(f"{key}_white", 0xF8FAFC, roughness=0.3)

        bw = cfg[" torso_w"]
        # Torso & Shirt Collar (Blender +Z is Up, -Y is Forward -> glTF +Y Up, +Z Forward!)
        torso = add_part("cube", "Torso", (0, 0, 0.56), (0.44 * bw, 0.30 * bw, 0.48), m_body, subdiv=2)
        torso.parent = root

        collar = add_part("cube", "Collar", (0, -0.02, 0.78), (0.24 * bw, 0.22, 0.08), m_white, subdiv=1)
        collar.parent = root

        # Head Group (Separated so runtime can nod head down at phone or look up at route map!)
        head_pivot = bpy.data.objects.new("HeadPivot", None)
        head_pivot.location = (0, 0, 0.84)
        bpy.context.collection.objects.link(head_pivot)
        head_pivot.parent = root

        head = add_part("sphere", "Head", (0, 0, 0.22), (0.44, 0.42, 0.42), m_skin, subdiv=1)
        head.parent = head_pivot

        # Expressive Comic Eyes & Eyebrows (Front is -Y in Blender -> +Z in Three.js)
        for sx in (-0.085, 0.085):
            eye = add_part("sphere", "Eye", (sx, -0.195, 0.23), (0.062, 0.035, 0.072), m_dark, subdiv=0)
            eye.parent = head_pivot
            shine = add_part("sphere", "EyeShine", (sx + 0.015, -0.212, 0.248), (0.02, 0.015, 0.02), m_white, subdiv=0)
            shine.parent = head_pivot

        # Nose / Blush
        nose = add_part("sphere", "Nose", (0, -0.215, 0.195), (0.048, 0.045, 0.04), m_sub if key == "drunk" else m_skin, subdiv=0)
        nose.parent = head_pivot

        # Limbs with dedicated pivots for procedural walking/sitting/holding strap!
        for side, sx in (("L", -0.12 * bw), ("R", 0.12 * bw)):
            lp = bpy.data.objects.new(f"LegPivot_{side}", None)
            lp.location = (sx, 0, 0.34)
            bpy.context.collection.objects.link(lp)
            lp.parent = root
            leg = add_part("cube", f"Leg_{side}", (0, 0, -0.14), (0.14 * bw, 0.15, 0.26), m_dark, subdiv=1)
            leg.parent = lp
            shoe = add_part("cube", f"Shoe_{side}", (0, -0.035, -0.28), (0.155 * bw, 0.22, 0.10), m_shoe, subdiv=1)
            shoe.parent = lp

        for side, sx in (("L", -0.27 * bw), ("R", 0.27 * bw)):
            ap = bpy.data.objects.new(f"ArmPivot_{side}", None)
            ap.location = (sx, 0, 0.74)
            bpy.context.collection.objects.link(ap)
            ap.parent = root
            arm_w = 0.16 if key == "giant" else 0.115
            arm = add_part("cube", f"Arm_{side}", (0, 0, -0.15), (arm_w, arm_w, 0.30), m_body if key != "giant" else m_skin, subdiv=1)
            arm.parent = ap
            hand = add_part("sphere", f"Hand_{side}", (0, 0, -0.31), (0.10, 0.10, 0.10), m_skin, subdiv=0)
            hand.parent = ap

        # Trait-specific comic accessories
        if key == "worker":
            hair = add_part("sphere", "Hair", (0, 0.02, 0.28), (0.45, 0.44, 0.34), m_dark, subdiv=1)
            hair.parent = head_pivot
            tie = add_part("cube", "Necktie", (0, -0.155, 0.62), (0.075, 0.03, 0.25), m_sub, subdiv=1)
            tie.parent = root
            bag = add_part("cube", "Briefcase", (-0.22, 0.12, 0.54), (0.28, 0.10, 0.26), m_dark, subdiv=1)
            bag.parent = root
        elif key == "giant":
            band = add_part("cyl", "Headband", (0, 0, 0.30), (0.445, 0.43, 0.08), m_sub)
            band.parent = head_pivot
            hair = add_part("cube", "SpikyHair", (0, 0.01, 0.41), (0.28, 0.28, 0.16), m_dark, subdiv=1)
            hair.parent = head_pivot
            pec_l = add_part("cube", "PecL", (-0.11, -0.17, 0.65), (0.22, 0.10, 0.18), m_body, subdiv=1)
            pec_r = add_part("cube", "PecR", (0.11, -0.17, 0.65), (0.22, 0.10, 0.18), m_body, subdiv=1)
            pec_l.parent = root
            pec_r.parent = root
        elif key == "elder":
            cap = add_part("sphere", "SunCap", (0, 0, 0.30), (0.45, 0.44, 0.26), m_sub, subdiv=1)
            visor = add_part("cyl", "Visor", (0, -0.13, 0.28), (0.46, 0.42, 0.028), m_sub)
            cap.parent = head_pivot
            visor.parent = head_pivot
            pack = add_part("cube", "HikingPack", (0, 0.21, 0.60), (0.34, 0.18, 0.38), m_sub, subdiv=1)
            pack.parent = root
        elif key == "drunk":
            hair = add_part("sphere", "MessyHair", (0, 0.02, 0.29), (0.46, 0.44, 0.32), m_dark, subdiv=1)
            tie_head = add_part("cyl", "HeadTie", (0, 0, 0.30), (0.445, 0.43, 0.065), m_sub)
            knot = add_part("cube", "TieTail", (0.18, -0.12, 0.29), (0.06, 0.16, 0.06), m_sub, rot=(0, 0.4, 0.3))
            cheek_l = add_part("sphere", "BlushL", (-0.13, -0.18, 0.18), (0.08, 0.03, 0.05), m_sub, subdiv=0)
            cheek_r = add_part("sphere", "BlushR", (0.13, -0.18, 0.18), (0.08, 0.03, 0.05), m_sub, subdiv=0)
            for p in (hair, tie_head, knot, cheek_l, cheek_r):
                p.parent = head_pivot
        elif key == "idol":
            m_gold = make_pbr_mat("idol_hair", 0xFDE047, roughness=0.32, emission=0.15)
            hair = add_part("sphere", "IdolHair", (0, 0.03, 0.27), (0.48, 0.46, 0.38), m_gold, subdiv=1)
            crown = add_part("torus", "HaloCrown", (0, 0, 0.45), (0.65, 0.65, 0.65), m_sub)
            hair.parent = head_pivot
            crown.parent = head_pivot

        # UV unwrap all generated meshes cleanly
        meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
        for o in meshes:
            bpy.context.view_layer.objects.active = o
            o.select_set(True)
            bpy.ops.object.mode_set(mode='EDIT')
            bpy.ops.mesh.select_all(action='SELECT')
            bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.02)
            bpy.ops.object.mode_set(mode='OBJECT')
            o.select_set(False)

    out_file = os.path.join(OUT_DIR, f"{key}.glb")
    bpy.ops.export_scene.gltf(
        filepath=out_file,
        export_format='GLB',
        export_yup=True,
        export_apply=True,
    )


SPECS = {
    "worker": {"body": 0x253347, "skin": 0xFCD34D, "sub": 0x3B82F6, " torso_w": 1.0, "height": 1.22},
    "giant": {"body": 0xDC2626, "skin": 0xFDBA74, "sub": 0xFACC15, " torso_w": 1.38, "height": 1.34},
    "elder": {"body": 0x16A34A, "skin": 0xFDE68A, "sub": 0xEA580C, " torso_w": 0.92, "height": 1.14},
    "drunk": {"body": 0x4D7C0F, "skin": 0xFCA5A5, "sub": 0xEF4444, " torso_w": 1.02, "height": 1.22},
    "idol": {"body": 0xEC4899, "skin": 0xFEF3C7, "sub": 0xFDE047, " torso_w": 0.94, "height": 1.24},
}

for k, spec in SPECS.items():
    build_stylized_character(k, spec)
