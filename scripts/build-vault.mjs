import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';

/**
 * Builds the complete Icon Vault from ccLeaf's public Vault library.
 *
 * The public site (https://ccvaults.com) exposes its catalogue through
 * /api/token + /api/assets/all and serves every icon from /assets/... .
 * We fetch the full manifest, download the files politely (4 at a time),
 * convert them to web-optimized WebP and write a compact search index.
 */

const API_BASE = 'https://ccvaults.com';
const API_KEY = '242gag58XGJjOfPPl9nFE8xz92YjMHysKyvVaJ';
const EXPECTED_COUNT = 3825;
const CONCURRENCY = 4;
const TARGET_BYTES = 80 * 1024 * 1024;
const USER_AGENT =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 EmixFG-Vault-Builder/1.0';
const BROWSER_HEADERS = {
  'user-agent': USER_AGENT,
  origin: 'https://ccvaults.com',
  referer: 'https://ccvaults.com/'
};

// Display order for the vault. Any category not listed is appended in source order.
const CATEGORY_ORDER = [
  '10. Items',
  '20. Blocks',
  '17.$ Structures',
  '15.$ Mobs',
  '60. Interface',
  '80. Particles',
  '50. Icons',
  '40. Weapons',
  '70.$ Titles',
  '30.$ Paintings',
  '75.$ GUI',
  '72.$ Backgrounds'
];

const ACRONYMS = new Map([
  ['tnt', 'TNT'],
  ['gui', 'GUI'],
  ['ui', 'UI'],
  ['xp', 'XP'],
  ['rgb', 'RGB'],
  ['npc', 'NPC'],
  ['smp', 'SMP'],
  ['pvp', 'PvP'],
  ['elytra', 'Elytra']
]);

function cleanLabel(label) {
  return String(label)
    .replace(/^\s*\d+\.\s*(\$\s*)?/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function slugify(label) {
  return cleanLabel(label)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function displayName(file) {
  const stem = file.replace(/\.[a-z0-9]+$/i, '');
  return stem
    .split(/[_\-.]+/)
    .filter(Boolean)
    .map((part) => {
      const lower = part.toLowerCase();
      if (ACRONYMS.has(lower)) return ACRONYMS.get(lower);
      if (/^[a-z][a-z0-9']*$/.test(part)) return part.charAt(0).toUpperCase() + part.slice(1);
      return part;
    })
    .join(' ');
}

function encodePath(parts) {
  return parts.filter(Boolean).map(encodeURIComponent).join('/');
}

function remoteAssetUrl(file) {
  return `${API_BASE}/assets/${encodePath([file.category, file.subcategory, file.file])}`;
}

async function getManifest() {
  const tokenRes = await fetch(`${API_BASE}/api/token`, {
    method: 'POST',
    headers: {
      ...BROWSER_HEADERS,
      'x-api-key': API_KEY,
      accept: 'application/json, text/plain, */*',
      'content-type': 'application/json'
    },
    body: '{}',
    signal: AbortSignal.timeout(30000)
  });
  if (!tokenRes.ok) {
    const details = (await tokenRes.text().catch(() => '')).replace(/\s+/g, ' ').slice(0, 240);
    throw new Error(`ccLeaf token request failed (${tokenRes.status}) ${details}`);
  }
  const tokenJson = await tokenRes.json();
  if (!tokenJson?.token) throw new Error('ccLeaf token response did not include a token');

  const assetsRes = await fetch(`${API_BASE}/api/assets/all`, {
    headers: {
      ...BROWSER_HEADERS,
      Authorization: `Bearer ${tokenJson.token}`,
      accept: 'application/json, text/plain, */*'
    },
    signal: AbortSignal.timeout(60000)
  });
  if (!assetsRes.ok) {
    const details = (await assetsRes.text().catch(() => '')).replace(/\s+/g, ' ').slice(0, 240);
    throw new Error(`ccLeaf assets request failed (${assetsRes.status}) ${details}`);
  }
  const payload = await assetsRes.json();
  const list = Array.isArray(payload) ? payload : [];
  const bucket = list.find((part) => part && Array.isArray(part.files));
  if (!bucket) throw new Error('ccLeaf assets response did not contain a file list');
  return bucket.files.filter((f) => f && f.file && f.category);
}

function orderCategories(files) {
  const present = [...new Set(files.map((f) => f.category))];
  const ordered = [...CATEGORY_ORDER.filter((c) => present.includes(c))];
  for (const cat of present) if (!ordered.includes(cat)) ordered.push(cat);
  return ordered;
}

function humanBytes(bytes) {
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

async function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function downloadAll(items, cacheDir) {
  let cursor = 0;
  let done = 0;
  let sourceBytes = 0;
  const failures = [];
  const started = Date.now();

  async function worker() {
    for (;;) {
      const index = cursor++;
      if (index >= items.length) return;
      const item = items[index];
      let lastError = null;

      for (let attempt = 1; attempt <= 4; attempt++) {
        try {
          const res = await fetch(item.remote, {
            headers: { ...BROWSER_HEADERS, accept: 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8' },
            signal: AbortSignal.timeout(45000)
          });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const buffer = Buffer.from(await res.arrayBuffer());
          if (buffer.length < 32) throw new Error('empty response');
          await writeFile(path.join(cacheDir, String(index)), buffer);
          sourceBytes += buffer.length;
          lastError = null;
          break;
        } catch (err) {
          lastError = err;
          if (attempt < 4) await sleep(350 * attempt * attempt);
        }
      }

      if (lastError) {
        failures.push({ index, file: item.remote, error: String(lastError?.message || lastError) });
      }

      done++;
      if (done % 200 === 0 || done === items.length) {
        const elapsed = ((Date.now() - started) / 1000).toFixed(0);
        console.log(`[vault] downloaded ${done}/${items.length} (${humanBytes(sourceBytes)}) in ${elapsed}s`);
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));

  if (failures.length) {
    const sample = failures
      .slice(0, 6)
      .map((f) => `${f.file} -> ${f.error}`)
      .join('; ');
    throw new Error(`${failures.length} icon download(s) failed: ${sample}`);
  }
  return { sourceBytes };
}

async function convertAll(items, cacheDir, outDir, maxEdge) {
  await rm(outDir, { recursive: true, force: true });
  await mkdir(outDir, { recursive: true });
  let totalBytes = 0;
  const started = Date.now();

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const input = await readFile(path.join(cacheDir, String(i)));
    const sourceMeta = await sharp(input, { failOn: 'none' }).metadata();
    const out = await sharp(input, { failOn: 'none' })
      .rotate()
      .resize({ width: maxEdge, height: maxEdge, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82, alphaQuality: 90, effort: 4 })
      .toBuffer({ resolveWithObject: true });

    const filePath = path.join(outDir, item.relPath);
    await mkdir(path.dirname(filePath), { recursive: true });
    await writeFile(filePath, out.data);

    item.width = sourceMeta.width || out.info.width;
    item.height = sourceMeta.height || out.info.height;
    item.outWidth = out.info.width;
    item.outHeight = out.info.height;
    item.bytes = out.data.length;
    totalBytes += out.data.length;

    if ((i + 1) % 500 === 0 || i + 1 === items.length) {
      const elapsed = ((Date.now() - started) / 1000).toFixed(0);
      console.log(
        `[vault] converted ${i + 1}/${items.length} at max ${maxEdge}px — ${humanBytes(totalBytes)} in ${elapsed}s`
      );
    }
  }
  return totalBytes;
}

export async function buildVault({ outDir, indexFile }) {
  const started = Date.now();
  console.log('[vault] fetching ccLeaf Vault manifest…');

  const files = await getManifest();
  if (files.length !== EXPECTED_COUNT && process.env.VAULT_ALLOW_COUNT_CHANGE !== '1') {
    throw new Error(
      `Expected ${EXPECTED_COUNT} icons in the ccLeaf Vault, found ${files.length}. ` +
        'Set VAULT_ALLOW_COUNT_CHANGE=1 to build with the new count.'
    );
  }

  const categoriesRaw = orderCategories(files);
  const categories = categoriesRaw.map((raw) => ({
    raw,
    name: cleanLabel(raw),
    slug: slugify(raw),
    count: files.filter((f) => f.category === raw).length
  }));

  if (new Set(categories.map((c) => c.slug)).size !== categories.length) {
    throw new Error('Category slugs are not unique');
  }

  // Build the item list grouped by category, alphabetical inside each category.
  const items = [];
  for (let catIndex = 0; catIndex < categories.length; catIndex++) {
    const cat = categories[catIndex];
    const group = files
      .filter((f) => f.category === cat.raw)
      .map((f) => ({
        name: displayName(f.file),
        file: f.file,
        category: f.category,
        categoryName: cat.name,
        categorySlug: cat.slug,
        subRaw: f.subcategory || null,
        sub: f.subcategory ? cleanLabel(f.subcategory) : '',
        remote: remoteAssetUrl(f)
      }))
      .sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true, sensitivity: 'base' }) || a.file.localeCompare(b.file));

    for (const item of group) items.push({ ...item, catIndex });
  }

  // Stable, filesystem-safe output names: vault/<category>/<cat>-<item>.webp
  items.forEach((item, i) => {
    item.index = i;
    item.relPath = `${item.categorySlug}/${String(item.catIndex + 1).padStart(2, '0')}-${String(i + 1).padStart(4, '0')}.webp`;
    item.publicPath = `vault/${item.relPath}`;
  });

  const cacheDir = await mkdtemp(path.join(os.tmpdir(), 'emixfg-vault-'));
  let summary;
  try {
    console.log(`[vault] downloading ${items.length} icons in ${categories.length} categories (${CONCURRENCY} at a time)…`);
    const { sourceBytes } = await downloadAll(items, cacheDir);

    let maxEdge = 640;
    let totalBytes = await convertAll(items, cacheDir, outDir, maxEdge);
    if (totalBytes > TARGET_BYTES) {
      console.warn(
        `[vault] ${humanBytes(totalBytes)} exceeds the ${humanBytes(TARGET_BYTES)} target; rebuilding at 512px`
      );
      maxEdge = 512;
      totalBytes = await convertAll(items, cacheDir, outDir, maxEdge);
    }

    const index = {
      version: 1,
      generated: new Date().toISOString(),
      source: 'ccLeaf Vault (McIcons) — https://ccvaults.com',
      count: items.length,
      totalBytes,
      maxEdge,
      categories: categories.map((c) => ({ slug: c.slug, name: c.name, count: c.count })),
      // [name, categoryIndex, subcategory, hostedPath, fullSizeUrl, originalWidth, originalHeight]
      items: items.map((it) => [it.name, it.catIndex, it.sub, it.publicPath, it.remote, it.width, it.height])
    };
    await writeFile(indexFile, JSON.stringify(index));
    summary = {
      count: items.length,
      categories: categories.length,
      totalBytes,
      sourceBytes,
      maxEdge,
      indexFile,
      seconds: Math.round((Date.now() - started) / 1000)
    };
    console.log(
      `[vault] index written: ${items.length} icons, ${categories.length} categories, ` +
        `${humanBytes(totalBytes)} hosted, built in ${summary.seconds}s`
    );
  } finally {
    await rm(cacheDir, { recursive: true, force: true });
  }

  return summary;
}
