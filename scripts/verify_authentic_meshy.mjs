import fs from 'node:fs';
import path from 'node:path';

const PEDS_DIR = path.resolve('public/models/peds');
const MANIFEST_PATH = path.resolve('scripts/meshy_manifest.json');
const MIN_BYTES = Math.floor(1.2 * 1024 * 1024); // 1.2 MiB minimum
const MIN_VERTICES = 5000;

function parseGlbStats(filePath) {
  const buf = fs.readFileSync(filePath);
  if (buf.length < 28) throw new Error(`Invalid GLB header (<28 bytes): ${filePath}`);
  const magic = buf.readUInt32LE(0);
  const version = buf.readUInt32LE(4);
  if (magic !== 0x46546c67 || version !== 2) {
    throw new Error(`Not a valid glTF 2.0 binary: ${filePath}`);
  }

  const jsonLen = buf.readUInt32LE(12);
  const jsonType = buf.readUInt32LE(16);
  if (jsonType !== 0x4e4f534a) throw new Error(`Missing JSON chunk in ${filePath}`);
  const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));

  const binChunkOffset = 20 + jsonLen;
  const binLen = binChunkOffset + 8 <= buf.length ? buf.readUInt32LE(binChunkOffset) : 0;

  // Count total vertices across all mesh primitives via POSITION accessor
  let vertices = 0;
  for (const mesh of gltf.meshes || []) {
    for (const prim of mesh.primitives || []) {
      const posIdx = prim.attributes?.POSITION;
      if (posIdx !== undefined && gltf.accessors?.[posIdx]) {
        vertices += gltf.accessors[posIdx].count || 0;
      }
    }
  }

  // Verify embedded PBR image buffers inside BIN chunk
  const images = gltf.images || [];
  let validImageBuffers = 0;
  let totalTextureBytes = 0;
  for (const img of images) {
    const mimeOk = img.mimeType === 'image/png' || img.mimeType === 'image/jpeg';
    const bv = img.bufferView !== undefined ? gltf.bufferViews?.[img.bufferView] : null;
    if (mimeOk && bv && bv.byteLength > 1024 && bv.byteOffset + bv.byteLength <= binLen) {
      validImageBuffers++;
      totalTextureBytes += bv.byteLength;
    }
  }

  const hasTexturedMaterial = (gltf.materials || []).some(
    (m) => m.pbrMetallicRoughness?.baseColorTexture !== undefined
  );

  return {
    bytes: buf.length,
    sizeMB: Number((buf.length / (1024 * 1024)).toFixed(2)),
    vertices,
    imageCount: validImageBuffers,
    texKB: Math.round(totalTextureBytes / 1024),
    hasTexturedMaterial,
    skins: (gltf.skins || []).length,
    animations: (gltf.animations || []).length,
  };
}

function main() {
  if (!fs.existsSync(MANIFEST_PATH)) {
    throw new Error(`Missing Meshy manifest: ${MANIFEST_PATH}`);
  }
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  const entries = manifest.peds || {};

  const rows = [];
  const errors = [];

  for (let i = 1; i <= 20; i++) {
    const id = `ped_${String(i).padStart(2, '0')}`;
    const file = path.join(PEDS_DIR, `${id}.glb`);
    const meta = entries[id];

    if (!meta || !meta.model_task_id) {
      errors.push(`[${id}] Missing authentic Meshy model_task_id in meshy_manifest.json`);
    }
    if (!fs.existsSync(file)) {
      errors.push(`[${id}] Missing GLB file at ${file}`);
      continue;
    }

    const stats = parseGlbStats(file);
    if (stats.bytes < MIN_BYTES) {
      errors.push(`[${id}] File size ${stats.sizeMB} MB is below 1.20 MB minimum`);
    }
    if (stats.vertices < MIN_VERTICES) {
      errors.push(`[${id}] Vertex count ${stats.vertices} is below ${MIN_VERTICES} minimum`);
    }
    if (stats.imageCount < 1 || !stats.hasTexturedMaterial) {
      errors.push(`[${id}] Missing embedded PBR image buffer (found ${stats.imageCount} images)`);
    }

    rows.push({
      ID: id,
      Size_MB: stats.sizeMB,
      Vertices: stats.vertices,
      PBR_Tex: `${stats.imageCount} (${stats.texKB}KB)`,
      Skins: stats.skins,
      Anims: stats.animations,
      Meshy_Model_Task: meta?.model_task_id || 'MISSING',
      Meshy_Rig_Task: meta?.rig_task_id || meta?.idle_anim_task_id || 'STATIC_PBR',
    });
  }

  console.table(rows);

  if (errors.length > 0) {
    console.error('\n[HARD-LOCK VERIFICATION FAILED]:');
    for (const e of errors) console.error(' -', e);
    process.exit(1);
  }

  const totalMB = rows.reduce((s, r) => s + r.Size_MB, 0).toFixed(2);
  const totalVerts = rows.reduce((s, r) => s + r.Vertices, 0);
  console.log(`\n[HARD-LOCK VERIFIED] All 20 authentic Meshy GLBs passed! Total: ${totalMB} MB, ${totalVerts.toLocaleString()} vertices.`);
}

main();
