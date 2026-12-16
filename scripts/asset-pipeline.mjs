import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = process.cwd();
const RAW_DIR = path.join(ROOT, 'scripts', 'raw_meshy');
const OUT_DIR = path.join(ROOT, 'public', 'models');
fs.mkdirSync(OUT_DIR, { recursive: true });

// Load optional .env silently
let meshyKey = process.env.MESHY_API_KEY || '';
const envPath = path.join(ROOT, '.env');
if (!meshyKey && fs.existsSync(envPath)) {
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const m = line.match(/^\s*MESHY_API_KEY\s*=\s*(.+)\s*$/);
    if (m) meshyKey = m[1].replace(/^['"]|['"]$/g, '');
  }
}

const CHAR_PROMPTS = {
  worker: 'Cute stylized 3D chibi Korean office worker in navy suit and blue tie, game character, T-pose',
  giant: 'Stylized 3D comic muscular gym bodybuilder in red tank top and yellow headband, game character',
  elder: 'Cute stylized 3D Korean hiking grandpa in green jacket, orange sun visor cap and backpack',
  drunk: 'Funny stylized 3D tipsy office worker with red necktie on forehead and flushed cheeks, game asset',
  idol: 'Cute stylized 3D K-pop idol character in pink pastel stage outfit with star accessories',
};

async function tryMeshyFetch() {
  if (!meshyKey) return false;
  fs.mkdirSync(RAW_DIR, { recursive: true });
  for (const [key, prompt] of Object.entries(CHAR_PROMPTS)) {
    const target = path.join(RAW_DIR, `${key}.glb`);
    if (fs.existsSync(target)) continue;
    try {
      const res = await fetch('https://api.meshy.ai/openapi/v2/text-to-3d', {
        method: 'POST',
        headers: { Authorization: `Bearer ${meshyKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'preview', prompt, art_style: 'cartoon', should_remesh: true }),
      });
      if (!res.ok) return false;
      const { result: taskId } = await res.json();
      for (let i = 0; i < 36; i++) {
        await new Promise((r) => setTimeout(r, 5000));
        const poll = await fetch(`https://api.meshy.ai/openapi/v2/text-to-3d/${taskId}`, {
          headers: { Authorization: `Bearer ${meshyKey}` },
        });
        const data = await poll.json();
        if (data.status === 'SUCCEEDED' && data.model_urls?.glb) {
          const glbRes = await fetch(data.model_urls.glb);
          fs.writeFileSync(target, Buffer.from(await glbRes.arrayBuffer()));
          break;
        }
        if (data.status === 'FAILED') break;
      }
    } catch {
      return false;
    }
  }
  return true;
}

function findBlender() {
  const candidates = ['blender'];
  const pf = 'C:\\Program Files\\Blender Foundation';
  if (fs.existsSync(pf)) {
    for (const dir of fs.readdirSync(pf).sort().reverse()) {
      const exe = path.join(pf, dir, 'blender.exe');
      if (fs.existsSync(exe)) candidates.unshift(exe);
    }
  }
  for (const cmd of candidates) {
    try {
      execFileSync(cmd, ['--version'], { stdio: 'ignore' });
      return cmd;
    } catch {
      // continue
    }
  }
  return null;
}

await tryMeshyFetch();
const blenderExe = findBlender();
if (blenderExe) {
  const pyScript = path.join(ROOT, 'scripts', 'blender_process.py');
  execFileSync(blenderExe, ['--background', '--factory-startup', '--python', pyScript], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  console.log('ASSET_PIPELINE_OK: Blender exported GLB models to public/models/');
} else {
  console.log('ASSET_PIPELINE_FALLBACK: Blender not found, runtime AssetLoader fallback active.');
}
