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


def clay_mat(name, hex_rgb, rough=0.52, metal=0.04, clearcoat=0.18, emission=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    r = ((hex_rgb >> 16) & 255) / 255.0
    g = ((hex_rgb >> 8) & 255) / 255.0
    b = (hex_rgb & 255) / 255.0
    lin = (pow(r, 2.2), pow(g, 2.2), pow(b, 2.2), 1.0)
    bsdf.inputs["Base Color"].default_value = lin
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = clearcoat
    if "Sheen Weight" in bsdf.inputs:
        bsdf.inputs["Sheen Weight"].default_value = 0.22
    if emission > 0 and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = lin
        bsdf.inputs["Emission Strength"].default_value = emission
    return mat


def add_clay_mesh(kind, name, loc, scale, mat, rot=(0, 0, 0), sub=2, bevel_w=0.16):
    if kind == "sphere":
        bpy.ops.mesh.primitive_uv_sphere_add(segments=28, ring_count=20, radius=0.5, location=loc, rotation=rot)
    elif kind == "box":
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    elif kind == "cyl":
        bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.5, depth=1.0, location=loc, rotation=rot)
    elif kind == "torus":
        bpy.ops.mesh.primitive_torus_add(major_segments=28, minor_segments=14, major_radius=0.35, minor_radius=0.10, location=loc, rotation=rot)

    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)

    if kind in ("box", "cyl") and bevel_w > 0:
        bev = obj.modifiers.new("Bevel", 'BEVEL')
        bev.width = bevel_w
        bev.segments = 4
        bev.limit_method = 'NONE'

    if sub > 0:
        ss = obj.modifiers.new("Subsurf", 'SUBSURF')
        ss.levels = sub
        ss.render_levels = sub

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


def make_peanut_head(parent, skin_mat, nose_mat, chubby=1.0):
    # Party-Animals style sculpted peanut clay head with puffed lower cheeks, 3D nose & ears!
    # NOTE: Keep FaceMesh UV as clean UV-sphere so runtime 512x512 FaceTextureGen maps cleanly onto front (-Y in Blender -> +Z in glTF)!
    face = add_clay_mesh("sphere", "FaceMesh", (0, 0, 0.23), (0.45 * chubby, 0.43, 0.44), skin_mat, rot=(0, 0, -math.pi / 2), sub=1, bevel_w=0)
    face.parent = parent

    # Sculpted chubby peanut cheeks
    for sx in (-0.145 * chubby, 0.145 * chubby):
        chk = add_clay_mesh("sphere", "CheekBlob", (sx, -0.10, 0.16), (0.20, 0.18, 0.17), skin_mat, sub=1, bevel_w=0)
        chk.parent = parent

    # 3D clay button nose & rounded ears
    nose = add_clay_mesh("sphere", "ClayNose", (0, -0.225, 0.21), (0.09, 0.08, 0.075), nose_mat, sub=1, bevel_w=0)
    nose.parent = parent
    for sx in (-0.225 * chubby, 0.225 * chubby):
        ear = add_clay_mesh("sphere", "ClayEar", (sx, 0, 0.22), (0.08, 0.10, 0.12), skin_mat, sub=1, bevel_w=0)
        ear.parent = parent


def export_glb(filename):
    out = os.path.join(OUT_DIR, filename)
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True, export_apply=True)


def build_character(key, cfg):
    clear_scene()
    root = bpy.data.objects.new("CharRoot", None)
    bpy.context.collection.objects.link(root)

    raw_file = os.path.join(RAW_DIR, f"char_{key}.glb")
    if os.path.exists(raw_file):
        bpy.ops.import_scene.gltf(filepath=raw_file)
        export_glb(f"char_{key}.glb")
        return

    m_skin = clay_mat(f"{key}_skin", cfg["skin"], rough=0.50)
    m_nose = clay_mat(f"{key}_nose", cfg.get("nose", cfg["skin"]), rough=0.45)
    m_top = clay_mat(f"{key}_top", cfg["top"], rough=0.56)
    m_sub = clay_mat(f"{key}_sub", cfg["sub"], rough=0.48)
    m_shirt = clay_mat(f"{key}_shirt", 0xF8FAFC, rough=0.45)
    m_pants = clay_mat(f"{key}_pants", cfg["pants"], rough=0.62)
    m_shoe = clay_mat(f"{key}_shoe", cfg["shoe"], rough=0.42)
    m_sole = clay_mat(f"{key}_sole", 0xF1F5F9, rough=0.5)
    m_hair = clay_mat(f"{key}_hair", cfg["hair_col"], rough=0.64)

    bw = cfg["bw"]

    # Sculpted Pear/Bean Clay Torso + Pelvis + Lapels/Vest folds
    pelvis = add_clay_mesh("sphere", "Pelvis", (0, 0, 0.36), (0.37 * bw, 0.29 * bw, 0.24), m_pants, sub=2)
    pelvis.parent = root

    torso = add_clay_mesh("box", "Torso", (0, 0, 0.59), (0.43 * bw, 0.31 * bw, 0.39), m_top, sub=3, bevel_w=0.22)
    torso.parent = root

    # Sculpted clothing details per archetype!
    if key == "worker":
        shirt = add_clay_mesh("box", "ShirtV", (0, -0.14 * bw, 0.66), (0.16, 0.06, 0.22), m_shirt, sub=2)
        tie = add_clay_mesh("box", "Necktie", (0, -0.165 * bw, 0.61), (0.068, 0.04, 0.23), m_sub, sub=2)
        badge_str = add_clay_mesh("torus", "Lanyard", (0, -0.09 * bw, 0.72), (0.35, 0.35, 0.25), m_sub, rot=(0.5, 0, 0), sub=1)
        id_card = add_clay_mesh("box", "IdBadge", (0.09, -0.17 * bw, 0.57), (0.075, 0.02, 0.10), m_shirt, sub=1)
        for p in (shirt, tie, badge_str, id_card):
            p.parent = root
    elif key == "giant":
        for sx in (-0.11 * bw, 0.11 * bw):
            pec = add_clay_mesh("sphere", "MusclePec", (sx, -0.13 * bw, 0.66), (0.23 * bw, 0.16, 0.18), m_top, sub=2)
            trap = add_clay_mesh("sphere", "MuscleTrap", (sx * 0.9, 0.01, 0.79), (0.18 * bw, 0.16, 0.13), m_skin, sub=1)
            pec.parent = root
            trap.parent = root
        stripe = add_clay_mesh("box", "GymStripe", (0, -0.165 * bw, 0.58), (0.36 * bw, 0.04, 0.05), m_sub, sub=2)
        stripe.parent = root
    elif key == "elder":
        vest_l = add_clay_mesh("box", "QuiltVestL", (-0.11, -0.14, 0.59), (0.17, 0.08, 0.34), m_sub, sub=2)
        vest_r = add_clay_mesh("box", "QuiltVestR", (0.11, -0.14, 0.59), (0.17, 0.08, 0.34), m_sub, sub=2)
        scarf = add_clay_mesh("torus", "FloralScarf", (0, -0.02, 0.77), (0.44, 0.40, 0.35), clay_mat("scarf", 0xF43F5E), sub=1)
        for p in (vest_l, vest_r, scarf):
            p.parent = root
    elif key == "drunk":
        collar_l = add_clay_mesh("box", "OpenCollarL", (-0.09, -0.14, 0.74), (0.10, 0.05, 0.10), m_shirt, rot=(0, 0.3, -0.4), sub=2)
        collar_r = add_clay_mesh("box", "OpenCollarR", (0.09, -0.14, 0.74), (0.10, 0.05, 0.10), m_shirt, rot=(0, -0.3, 0.4), sub=2)
        belly = add_clay_mesh("sphere", "BeerBelly", (0, -0.09, 0.51), (0.34, 0.26, 0.22), m_skin, sub=2)
        for p in (collar_l, collar_r, belly):
            p.parent = root
    elif key == "idol":
        crop = add_clay_mesh("box", "CropInner", (0, -0.145, 0.62), (0.18, 0.06, 0.28), m_shirt, sub=2)
        trim_l = add_clay_mesh("box", "TweedL", (-0.11, -0.15, 0.63), (0.14, 0.07, 0.31), m_sub, sub=2)
        trim_r = add_clay_mesh("box", "TweedR", (0.11, -0.15, 0.63), (0.14, 0.07, 0.31), m_sub, sub=2)
        for p in (crop, trim_l, trim_r):
            p.parent = root

    # HeadPivot at Z=0.80
    head_piv = bpy.data.objects.new("HeadPivot", None)
    head_piv.location = (0, 0, 0.80)
    bpy.context.collection.objects.link(head_piv)
    head_piv.parent = root
    make_peanut_head(head_piv, m_skin, m_nose, chubby=1.06 if key in ("elder", "drunk") else 1.0)

    # Sculpted 3D Clay Hair / Headgear per archetype
    if key == "elder":
        # Grape-cluster bouncy grandma perm + sun visor!
        for lat in (0.35, 0.75, 1.15, 1.50):
            rr = math.sin(lat) * 0.225
            zz = math.cos(lat) * 0.22 + 0.24
            cnt = max(6, int(rr * 46))
            for k in range(cnt):
                ang = (k / cnt) * math.pi * 2
                py = math.sin(ang) * rr
                if py < -0.10 and zz < 0.29:
                    continue
                curl = add_clay_mesh("sphere", "PermCurl", (math.cos(ang) * rr, py, zz), (0.135, 0.135, 0.135), m_hair, sub=1, bevel_w=0)
                curl.parent = head_piv
        visor = add_clay_mesh("box", "SunVisor", (0, -0.21, 0.30), (0.36, 0.18, 0.035), m_sub, rot=(0.22, 0, 0), sub=2)
        visor.parent = head_piv
    elif key == "giant":
        band = add_clay_mesh("torus", "SweatBand", (0, 0, 0.31), (0.62, 0.59, 0.35), m_sub, sub=1)
        tuft = add_clay_mesh("box", "BuzzTop", (0, 0.01, 0.42), (0.28, 0.28, 0.14), m_hair, sub=2)
        band.parent = head_piv
        tuft.parent = head_piv
    elif key == "drunk":
        messy = add_clay_mesh("sphere", "DrunkHair", (0, 0.03, 0.31), (0.46, 0.44, 0.32), m_hair, sub=2, bevel_w=0)
        head_tie = add_clay_mesh("torus", "ForeheadTie", (0, 0, 0.30), (0.62, 0.59, 0.28), m_sub, sub=1)
        tail = add_clay_mesh("box", "TieKnot", (0.23, -0.05, 0.28), (0.14, 0.05, 0.06), m_sub, rot=(0, 0.5, 0.3), sub=2)
        for p in (messy, head_tie, tail):
            p.parent = head_piv
    elif key == "idol":
        bob = add_clay_mesh("sphere", "IdolHair", (0, 0.04, 0.28), (0.49, 0.46, 0.40), m_hair, sub=2, bevel_w=0)
        bang = add_clay_mesh("box", "SideBang", (0.04, -0.17, 0.36), (0.34, 0.12, 0.11), m_hair, rot=(0, -0.18, 0), sub=2)
        shades = add_clay_mesh("box", "TintShades", (0, -0.20, 0.34), (0.32, 0.08, 0.08), clay_mat("shades", 0x111827, rough=0.15, clearcoat=0.8), rot=(-0.25, 0, 0), sub=2)
        for p in (bob, bang, shades):
            p.parent = head_piv
    else:
        pomade = add_clay_mesh("sphere", "WorkerHair", (0, 0.03, 0.31), (0.46, 0.44, 0.32), m_hair, sub=2, bevel_w=0)
        part_wave = add_clay_mesh("box", "PomadeWave", (0.05, -0.16, 0.39), (0.30, 0.14, 0.11), m_hair, rot=(0, -0.2, 0), sub=2)
        pomade.parent = head_piv
        part_wave.parent = head_piv

    # Articulated Chubby Clay Legs & Rounded Toy Sneakers
    for side, sx in (("L", -0.105 * bw), ("R", 0.105 * bw)):
        lp = bpy.data.objects.new(f"LegPivot_{side}", None)
        lp.location = (sx, 0, 0.34)
        bpy.context.collection.objects.link(lp)
        lp.parent = root

        leg = add_clay_mesh("box", f"Leg_{side}", (0, 0, -0.14), (0.145 * bw, 0.15, 0.25), m_pants, sub=2, bevel_w=0.22)
        shoe = add_clay_mesh("box", f"Shoe_{side}", (0, -0.04, -0.28), (0.165 * bw, 0.25, 0.11), m_shoe, sub=2, bevel_w=0.22)
        sole = add_clay_mesh("box", f"Sole_{side}", (0, -0.04, -0.325), (0.172 * bw, 0.26, 0.032), m_sole, sub=1)
        for p in (leg, shoe, sole):
            p.parent = lp

    # Articulated Chubby Clay Arms + Mitten Hands + BagPivot (so they can hug briefcase/backpack to chest during alight tell!)
    for side, sx in (("L", -0.255 * bw), ("R", 0.255 * bw)):
        ap = bpy.data.objects.new(f"ArmPivot_{side}", None)
        ap.location = (sx, 0, 0.72)
        bpy.context.collection.objects.link(ap)
        ap.parent = root

        aw = 0.17 if key == "giant" else 0.125
        arm_m = m_skin if key == "giant" else (m_shirt if key == "drunk" else m_top)
        arm = add_clay_mesh("box", f"Arm_{side}", (0, 0, -0.14), (aw, aw, 0.27), arm_m, sub=2, bevel_w=0.24)
        hand = add_clay_mesh("sphere", f"Hand_{side}", (0, -0.02, -0.29), (0.115, 0.115, 0.115), m_skin, sub=1, bevel_w=0)
        arm.parent = ap
        hand.parent = ap

    # CarryBagPivot attached to root (can shift from side/back to front chest hug when preparing to alight!)
    bag_piv = bpy.data.objects.new("BagPivot", None)
    bag_piv.location = (0, 0, 0.54)
    bpy.context.collection.objects.link(bag_piv)
    bag_piv.parent = root

    if key == "worker":
        m_leather = clay_mat("leather", 0x5C3317, rough=0.44)
        case = add_clay_mesh("box", "Briefcase", (-0.28, -0.02, -0.16), (0.09, 0.30, 0.23), m_leather, sub=2)
        handle = add_clay_mesh("torus", "CaseHandle", (-0.28, -0.02, -0.03), (0.18, 0.08, 0.16), m_leather, rot=(0, math.pi / 2, 0), sub=1)
        case.parent = bag_piv
        handle.parent = bag_piv
    elif key == "elder":
        m_pack = clay_mat("hikepack", 0x15803D, rough=0.55)
        pack = add_clay_mesh("box", "HikeBackpack", (0, 0.20, 0.06), (0.31, 0.18, 0.34), m_pack, sub=2)
        roll = add_clay_mesh("cyl", "SleepRoll", (0, 0.20, 0.26), (0.11, 0.11, 0.34), m_sub, rot=(0, math.pi / 2, 0), sub=1)
        pack.parent = bag_piv
        roll.parent = bag_piv
    elif key == "drunk":
        m_soju = clay_mat("soju", 0x16A34A, rough=0.18, clearcoat=0.7)
        bottle = add_clay_mesh("cyl", "SojuBottle", (-0.26, -0.10, -0.12), (0.075, 0.075, 0.21), m_soju, rot=(0.5, 0, 0), sub=1)
        bottle.parent = bag_piv
    elif key == "idol":
        m_bag = clay_mat("minibag", 0xFDE047, rough=0.38)
        purse = add_clay_mesh("box", "IdolPurse", (-0.23, -0.05, -0.10), (0.09, 0.19, 0.16), m_bag, sub=2)
        purse.parent = bag_piv
    elif key == "giant":
        m_duffel = clay_mat("duffel", 0x1E293B, rough=0.5)
        shaker = add_clay_mesh("cyl", "ProteinShaker", (-0.34, -0.08, -0.10), (0.09, 0.09, 0.19), m_duffel, sub=1)
        shaker.parent = bag_piv

    export_glb(f"char_{key}.glb")


def build_props():
    # 1. Molded Ergonomic Subway Seat (`seat_bench.glb`) with bucket contour!
    clear_scene()
    m_seat = clay_mat("SeatPlastic", 0xFFFFFF, rough=0.44, clearcoat=0.25)
    m_frame = clay_mat("SeatSteel", 0xCBD5E1, rough=0.25, metal=0.78)
    cushion = add_clay_mesh("box", "SeatCushion", (0, -0.03, 0.39), (0.78, 0.58, 0.13), m_seat, sub=3, bevel_w=0.22)
    back = add_clay_mesh("box", "SeatBack", (0, 0.23, 0.69), (0.78, 0.13, 0.54), m_seat, rot=(0.12, 0, 0), sub=3, bevel_w=0.22)
    bolster_l = add_clay_mesh("box", "BolsterL", (-0.33, -0.02, 0.42), (0.11, 0.52, 0.08), m_seat, sub=2)
    bolster_r = add_clay_mesh("box", "BolsterR", (0.33, -0.02, 0.42), (0.11, 0.52, 0.08), m_seat, sub=2)
    ped = add_clay_mesh("box", "Pedestal", (0, 0.02, 0.17), (0.72, 0.46, 0.32), m_frame, sub=1, bevel_w=0.08)
    export_glb("seat_bench.glb")

    # 2. Rounded Triangular Subway Hand Strap (`hand_strap.glb`)
    clear_scene()
    m_belt = clay_mat("StrapBelt", 0x334155, rough=0.5)
    m_ring = clay_mat("StrapHandle", 0xF97316, rough=0.4, clearcoat=0.25)
    belt = add_clay_mesh("box", "Belt", (0, 0, -0.10), (0.035, 0.02, 0.20), m_belt, sub=1)
    grip = add_clay_mesh("torus", "TriRing", (0, 0, -0.26), (0.24, 0.24, 0.22), m_ring, rot=(math.pi / 2, 0, 0), sub=1)
    export_glb("hand_strap.glb")

    # 3. Rolling Yellow Hard-Shell Suitcase (`suitcase.glb`)
    clear_scene()
    m_yel = clay_mat("SuitcaseYel", 0xFACC15, rough=0.34, clearcoat=0.4)
    m_blk = clay_mat("SuitcaseBlk", 0x1E293B, rough=0.45)
    body = add_clay_mesh("box", "CaseBody", (0, 0, 0.34), (0.42, 0.26, 0.52), m_yel, sub=3, bevel_w=0.2)
    for rx in (-0.11, 0, 0.11):
        rib = add_clay_mesh("box", "CaseRib", (rx, 0, 0.34), (0.03, 0.28, 0.44), m_yel, sub=1)
    bar_l = add_clay_mesh("cyl", "BarL", (-0.09, 0, 0.64), (0.024, 0.024, 0.22), m_blk, sub=0)
    bar_r = add_clay_mesh("cyl", "BarR", (0.09, 0, 0.64), (0.024, 0.024, 0.22), m_blk, sub=0)
    grip = add_clay_mesh("box", "Grip", (0, 0, 0.75), (0.22, 0.04, 0.04), m_blk, sub=2)
    for wx in (-0.14, 0.14):
        for wy in (-0.09, 0.09):
            add_clay_mesh("sphere", "Wheel", (wx, wy, 0.05), (0.09, 0.09, 0.09), m_blk, sub=1, bevel_w=0)
    export_glb("suitcase.glb")

    # 4. Granny Floral Wheeled Market Cart (`cart.glb`)
    clear_scene()
    m_purp = clay_mat("CartBag", 0x7E22CE, rough=0.58)
    m_flw1 = clay_mat("FlwPink", 0xF43F5E, rough=0.5)
    m_flw2 = clay_mat("FlwYel", 0xFDE047, rough=0.5)
    m_stl = clay_mat("CartFrame", 0xCBD5E1, rough=0.25, metal=0.75)
    bag = add_clay_mesh("box", "CartPouch", (0, 0, 0.40), (0.44, 0.36, 0.56), m_purp, sub=3, bevel_w=0.22)
    flap = add_clay_mesh("box", "CartFlap", (0, -0.02, 0.66), (0.45, 0.38, 0.12), m_flw1, sub=2)
    for idx, (fx, fy, fz) in enumerate([(-0.14, -0.18, 0.44), (0.13, -0.18, 0.32), (0, -0.19, 0.52), (-0.12, 0.18, 0.40), (0.14, 0.18, 0.48)]):
        add_clay_mesh("sphere", f"Flower_{idx}", (fx, fy, fz), (0.09, 0.04, 0.09), m_flw2 if idx % 2 == 0 else m_flw1, sub=1, bevel_w=0)
    handle = add_clay_mesh("torus", "CartHandle", (0, 0.12, 0.78), (0.36, 0.36, 0.25), m_stl, rot=(math.pi / 2, 0, 0), sub=1)
    for wx in (-0.23, 0.23):
        add_clay_mesh("cyl", "CartWheel", (wx, 0.10, 0.11), (0.22, 0.22, 0.06), clay_mat("w", 0x1E293B), rot=(0, math.pi / 2, 0), sub=1)
    export_glb("cart.glb")

    # 5. Extra Accessory Headsets / Hipster Beanie (`acc_hipster.glb`)
    clear_scene()
    m_bean = clay_mat("HipBeanie", 0x10B981, rough=0.62)
    m_hp = clay_mat("HipPhones", 0xF8FAFC, rough=0.3, clearcoat=0.5)
    add_clay_mesh("sphere", "Beanie", (0, 0.01, 0.33), (0.47, 0.45, 0.32), m_bean, sub=2, bevel_w=0)
    add_clay_mesh("torus", "Cuff", (0, 0, 0.27), (0.63, 0.60, 0.32), m_bean, sub=1)
    add_clay_mesh("torus", "HeadBand", (0, 0, 0.25), (0.68, 0.66, 0.30), m_hp, rot=(math.pi / 2, 0, 0), sub=1)
    for hx in (-0.24, 0.24):
        add_clay_mesh("box", "EarCup", (hx, 0, 0.21), (0.08, 0.13, 0.15), m_hp, sub=2)
    export_glb("acc_hipster.glb")


CHAR_CFGS = {
    "worker": {"skin": 0xF4C6A8, "top": 0x1E293B, "sub": 0x2563EB, "pants": 0x0F172A, "shoe": 0x111827, "hair_col": 0x18181B, "bw": 1.0},
    "giant": {"skin": 0xDF9E72, "top": 0xDC2626, "sub": 0xFACC15, "pants": 0x1F2937, "shoe": 0xF8FAFC, "hair_col": 0x111827, "bw": 1.36},
    "elder": {"skin": 0xF1C09E, "top": 0x4D7C0F, "sub": 0xF97316, "pants": 0x334155, "shoe": 0x451A03, "hair_col": 0x6B21A8, "bw": 0.95},
    "drunk": {"skin": 0xEE9B92, "nose": 0xE11D48, "top": 0xE2E8F0, "sub": 0xEF4444, "pants": 0x1E293B, "shoe": 0x111827, "hair_col": 0x1F2937, "bw": 1.04},
    "idol": {"skin": 0xF9DCC8, "top": 0xEC4899, "sub": 0xFEF08A, "pants": 0xF8FAFC, "shoe": 0xFFFFFF, "hair_col": 0xF472B6, "bw": 0.94},
}

for k, c in CHAR_CFGS.items():
    build_character(k, c)

build_props()
print("CLAY_GLB_EXPORT_COMPLETE")
