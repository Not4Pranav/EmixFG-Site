import { cp, mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildVault } from './build-vault.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');

// Only these files are shipped. Notes, reference files and scripts stay out of the build.
const ROOT_FILES = ['index.html', 'vault.html', 'licensing.html', '404.html', 'robots.txt', 'sitemap.xml'];
const ROOT_DIRS = ['assets'];

const vaultOnly = process.argv.includes('--vault-only');

async function main() {
  if (vaultOnly) {
    await mkdir(dist, { recursive: true });
  } else {
    await rm(dist, { recursive: true, force: true });
    await mkdir(dist, { recursive: true });

    for (const file of ROOT_FILES) {
      await cp(path.join(root, file), path.join(dist, file));
    }
    for (const dir of ROOT_DIRS) {
      await cp(path.join(root, dir), path.join(dist, dir), { recursive: true });
    }
    console.log(`[build] copied ${ROOT_FILES.length} files and ${ROOT_DIRS.length} asset folder(s) to dist/`);
  }

  const summary = await buildVault({
    outDir: path.join(dist, 'vault'),
    indexFile: path.join(dist, 'vault-index.json')
  });

  console.log(
    `[build] ready — ${summary.count} icons across ${summary.categories} categories, ` +
      `${(summary.totalBytes / 1024 / 1024).toFixed(1)} MB WebP at max ${summary.maxEdge}px ` +
      `(from ${(summary.sourceBytes / 1024 / 1024).toFixed(1)} MB of originals)`
  );
}

main().catch((err) => {
  console.error('[build] FAILED:', err?.stack || err);
  process.exit(1);
});
