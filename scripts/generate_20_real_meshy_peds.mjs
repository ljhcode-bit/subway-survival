import fs from 'node:fs';
import path from 'node:path';

const MANIFEST_PATH = path.resolve('scripts/meshy_manifest.json');
const CONCEPTS_DIR = path.resolve('public/concepts');
const PEDS_DIR = path.resolve('public/models/peds');

export const PED_SPECS = [
  { id: 'ped_01', gender: 'M', height: 1.74, role: 'office', trait: 'OFFICE', desc: '40s Korean male office section chief, charcoal grey business suit, necktie, leather dress shoes' },
  { id: 'ped_02', gender: 'F', height: 1.65, role: 'office', trait: 'OFFICE', desc: '20s Korean female office worker, beige trench coat, slacks, shoulder bag, long straight hair' },
  { id: 'ped_03', gender: 'M', height: 1.64, role: 'elder',  trait: 'ELDER',  desc: '60s Korean hiking grandfather, khaki outdoor hiking jacket, dark pants, orange beanie, backpack' },
  { id: 'ped_04', gender: 'F', height: 1.56, role: 'elder',  trait: 'ELDER',  desc: '60s Korean grandmother, floral quilted lightweight vest, plum top, short curly perm, sun visor' },
  { id: 'ped_05', gender: 'M', height: 1.85, role: 'gym',    trait: 'GYMBRO', desc: '30s Korean muscular gym bro, burgundy sleeveless tank top, muscular arms, black shorts, sneakers' },
  { id: 'ped_06', gender: 'M', height: 1.77, role: 'student',trait: 'OFFICE', desc: '20s Korean male university student, denim jacket over grey hoodie, blue jeans, sneakers, backpack' },
  { id: 'ped_07', gender: 'M', height: 1.73, role: 'dev',    trait: 'OFFICE', desc: '30s Korean male IT developer, black short puffer jacket, glasses, plaid shirt, jeans, laptop backpack' },
  { id: 'ped_08', gender: 'M', height: 1.71, role: 'drunk',  trait: 'DRUNK',  desc: '50s Korean tipsy middle-aged salaryman, rumpled white dress shirt, loosened tie, flushed face' },
  { id: 'ped_09', gender: 'F', height: 1.67, role: 'hipster',trait: 'OFFICE', desc: '20s Korean Seongsu hipster woman, black cropped leather jacket, wide denim jeans, headphones on neck' },
  { id: 'ped_10', gender: 'M', height: 1.81, role: 'hipster',trait: 'IDOL',   desc: '20s Korean Seongsu hipster man, oversized charcoal long coat, black beanie, tinted sunglasses' },
  { id: 'ped_11', gender: 'F', height: 1.69, role: 'office', trait: 'OFFICE', desc: '30s Korean career woman, tailored black long coat, office ID lanyard, tailored pants, low bun' },
  { id: 'ped_12', gender: 'M', height: 1.74, role: 'dev',    trait: 'OFFICE', desc: '40s Korean self-employed man, navy quilted lightweight puffer, cotton pants, black baseball cap' },
  { id: 'ped_13', gender: 'M', height: 1.72, role: 'student',trait: 'OFFICE', desc: 'Korean male high school student, navy school uniform blazer and knit vest, backpack, neat bangs' },
  { id: 'ped_14', gender: 'M', height: 1.84, role: 'idol',   trait: 'IDOL',   desc: '20s Gangnam-style tall Korean man, cream wool overcoat, black turtleneck, ash-brown parted hair' },
  { id: 'ped_15', gender: 'F', height: 1.68, role: 'idol',   trait: 'IDOL',   desc: '20s Gangnam-style Korean woman, tweed jacket, midi skirt and boots, long wavy hair, handbag' },
  { id: 'ped_16', gender: 'F', height: 1.61, role: 'elder',  trait: 'ELDER',  desc: '50s Korean middle-aged mother, burgundy wool coat, silk scarf, neat bob haircut' },
  { id: 'ped_17', gender: 'M', height: 1.76, role: 'office', trait: 'OFFICE', desc: '30s Korean male assistant manager, navy business suit, silver glasses, crossbody briefcase' },
  { id: 'ped_18', gender: 'M', height: 1.67, role: 'elder',  trait: 'ELDER',  desc: '70s white-haired Korean gentleman, hunting cap, grey tweed jacket and cardigan, beige pants' },
  { id: 'ped_19', gender: 'F', height: 1.63, role: 'dev',    trait: 'OFFICE', desc: '20s Korean female job seeker, black knee-length long puffer coat, grey joggers, ponytail' },
  { id: 'ped_20', gender: 'M', height: 1.87, role: 'gym',    trait: 'GYMBRO', desc: '40s sturdy-build Korean man, dark brown leather flight jacket, dark jeans, work boots, crew cut' },
];

function loadManifest() {
  if (fs.existsSync(MANIFEST_PATH)) {
    return JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  }
  const peds = {};
  for (const s of PED_SPECS) peds[s.id] = { ...s, status: 'INIT' };
  return { updatedAt: new Date().toISOString(), peds };
}

function saveManifest(m) {
  m.updatedAt = new Date().toISOString();
  fs.mkdirSync(path.dirname(MANIFEST_PATH), { recursive: true });
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(m, null, 2));
}

async function fetchWithRetry(url, options = {}, maxRetries = 5) {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const res = await fetch(url, options);
    if (res.ok) return res;
    if ((res.status === 429 || res.status >= 500) && attempt < maxRetries) {
      const waitMs = Math.min(30000, 1500 * Math.pow(2, attempt));
      await new Promise((r) => setTimeout(r, waitMs));
      continue;
    }
    const txt = await res.text().catch(() => '');
    throw new Error(`HTTP ${res.status} on ${url}: ${txt.slice(0, 240)}`);
  }
}

async function cmdInit() {
  const m = loadManifest();
  const sizes = [];
  for (const s of PED_SPECS) {
    if (!m.peds[s.id]) m.peds[s.id] = { ...s, status: 'INIT' };
    const pPng = path.join(CONCEPTS_DIR, `${s.id}.png`);
    if (fs.existsSync(pPng)) {
      const bytes = fs.statSync(pPng).size;
      m.peds[s.id].conceptPath = `public/concepts/${s.id}.png`;
      m.peds[s.id].conceptBytes = bytes;
      sizes.push({ id: s.id, format: 'png', bytes });
    }
  }
  saveManifest(m);
  console.log(JSON.stringify(sizes));
}

async function cmdPutUploads(jsonPath) {
  const items = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
  const m = loadManifest();
  for (const it of items) {
    const filePath = path.join(CONCEPTS_DIR, `${it.id}.png`);
    const body = fs.readFileSync(filePath);
    await fetchWithRetry(it.upload_url, {
      method: 'PUT',
      headers: it.upload_headers,
      body,
    });
    m.peds[it.id].upload_id = it.upload_id;
    m.peds[it.id].status = 'UPLOADED';
    saveManifest(m);
    console.log(`PUT_OK:${it.id}:${it.upload_id}`);
  }
}

async function cmdRecord(jsonStrOrFile) {
  const patch = fs.existsSync(jsonStrOrFile)
    ? JSON.parse(fs.readFileSync(jsonStrOrFile, 'utf8'))
    : JSON.parse(jsonStrOrFile);
  const m = loadManifest();
  for (const [id, data] of Object.entries(patch)) {
    m.peds[id] = { ...(m.peds[id] || {}), ...data };
  }
  saveManifest(m);
  console.log('MANIFEST_UPDATED:', Object.keys(patch).join(','));
}

async function cmdDownload(jsonPath) {
  const items = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
  const m = loadManifest();
  fs.mkdirSync(PEDS_DIR, { recursive: true });
  for (const it of items) {
    const outFile = it.outFile ? path.resolve(it.outFile) : path.join(PEDS_DIR, `${it.id}.glb`);
    fs.mkdirSync(path.dirname(outFile), { recursive: true });
    const res = await fetchWithRetry(it.url);
    const ab = await res.arrayBuffer();
    const buf = Buffer.from(ab);
    fs.writeFileSync(outFile, buf);
    if (it.id && m.peds[it.id]) {
      m.peds[it.id].glbBytes = buf.length;
      m.peds[it.id].status = 'DOWNLOADED';
      saveManifest(m);
    }
    console.log(`DL_OK:${it.id || path.basename(outFile)}:${(buf.length / 1048576).toFixed(2)}MB`);
  }
}

const [cmd, arg] = process.argv.slice(2);
if (cmd === 'init') await cmdInit();
else if (cmd === 'put-uploads') await cmdPutUploads(arg);
else if (cmd === 'record') await cmdRecord(arg);
else if (cmd === 'download') await cmdDownload(arg);
else {
  console.log('Usage: node scripts/generate_20_real_meshy_peds.mjs <init|put-uploads|record|download> [arg]');
}
