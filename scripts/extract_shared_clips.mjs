import fs from 'node:fs';
import path from 'node:path';

const ANIMS_DIR = path.resolve('public/models/peds/anims');
const SOURCES = [
  { key: 'Walk', file: 'walk.glb' },
  { key: 'Run', file: 'run.glb' },
  { key: 'SitMale', file: 'sit_m.glb' },
  { key: 'SitFemale', file: 'sit_f.glb' },
  { key: 'SitDoze', file: 'doze.glb' },
];

function readAccessorFloats(gltf, binBuf, accessorIdx) {
  const acc = gltf.accessors[accessorIdx];
  const bv = gltf.bufferViews[acc.bufferView];
  const comps = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[acc.type];
  const byteOffset = (bv.byteOffset || 0) + (acc.byteOffset || 0);
  const stride = bv.byteStride || comps * 4;
  const out = new Array(acc.count * comps);
  for (let i = 0; i < acc.count; i++) {
    const base = byteOffset + i * stride;
    for (let c = 0; c < comps; c++) {
      out[i * comps + c] = Number(binBuf.readFloatLE(base + c * 4).toFixed(5));
    }
  }
  return out;
}

function extractClip(filePath, clipName) {
  const buf = fs.readFileSync(filePath);
  const jsonLen = buf.readUInt32LE(12);
  const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
  const binStart = 20 + jsonLen + 8;
  const binLen = buf.readUInt32LE(20 + jsonLen);
  const binBuf = buf.subarray(binStart, binStart + binLen);

  const anim = gltf.animations[0];
  let duration = 0;
  const tracks = [];

  for (const ch of anim.channels) {
    const node = gltf.nodes[ch.target.node];
    if (!node || !node.name) continue;
    const pathType = ch.target.path;
    if (pathType !== 'rotation' && pathType !== 'translation') continue;

    // Keep rotation tracks for all skeleton bones + vertical bounce/seat height on Hips!
    if (pathType === 'translation' && node.name !== 'mixamorig:Hips') continue;

    const sampler = anim.samplers[ch.sampler];
    const times = readAccessorFloats(gltf, binBuf, sampler.input);
    const values = readAccessorFloats(gltf, binBuf, sampler.output);
    if (times.length === 0) continue;
    duration = Math.max(duration, times[times.length - 1]);

    if (pathType === 'translation' && node.name === 'mixamorig:Hips') {
      // Remove mocap room X/Z offset so character stays centered on SeatSlot / Passenger.position
      let sumX = 0;
      let sumZ = 0;
      const n = values.length / 3;
      for (let i = 0; i < n; i++) {
        sumX += values[i * 3];
        sumZ += values[i * 3 + 2];
      }
      const avgX = sumX / n;
      const avgZ = sumZ / n;
      for (let i = 0; i < n; i++) {
        values[i * 3] = Number((values[i * 3] - avgX).toFixed(5));
        values[i * 3 + 2] = Number((values[i * 3 + 2] - avgZ).toFixed(5));
      }
    }

    tracks.push({
      name: `${node.name}.${pathType === 'rotation' ? 'quaternion' : 'position'}`,
      type: pathType === 'rotation' ? 'quaternion' : 'vector',
      times,
      values,
    });
  }

  return { name: clipName, duration: Number(duration.toFixed(4)), tracks };
}

const bundle = {};
for (const src of SOURCES) {
  const fp = path.join(ANIMS_DIR, src.file);
  bundle[src.key] = extractClip(fp, src.key);
}

const outJson = path.join(ANIMS_DIR, 'shared_clips.json');
fs.writeFileSync(outJson, JSON.stringify(bundle));
const kb = Math.round(fs.statSync(outJson).size / 1024);

// Remove the 6 temporary ~8MB duplicate-skin GLB files in anims/ (keeping all 20 untouched ped_01..20.glb intact!)
for (const f of fs.readdirSync(ANIMS_DIR)) {
  if (f.endsWith('.glb')) fs.unlinkSync(path.join(ANIMS_DIR, f));
}

console.log(`EXTRACTED_CLIPS_OK:${kb}KB:`, Object.keys(bundle).map((k) => `${k}(${bundle[k].tracks.length}t,${bundle[k].duration}s)`).join(', '));
