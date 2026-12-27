# EmixFG — Portfolio & Icon Vault

The EmixFG portfolio site (Minecraft thumbnails, identity PFPs and commissions) plus the **Icon Vault**: all 3,825 icons from ccLeaf's public Minecraft Vault, searchable and hosted in web-optimized form.

Live site: <https://emixfg.vercel.app>

The previous portfolio at `emixfgportfolio.netlify.app` is separate and untouched by this project.

## Tech

- Plain HTML, CSS and vanilla JavaScript. No runtime framework, no database, no cookies, no analytics.
- Self-hosted fonts (Bricolage Grotesque, Archivo, Instrument Serif) and self-hosted portfolio artwork.
- A small Node build step (`scripts/build.mjs`) that:
  1. copies the static site into `dist/`;
  2. asks ccLeaf's public Vault API for the icon catalogue (3,825 files, 12 categories);
  3. downloads every icon (4 at a time, with retries), converts each to WebP (max 640px longest edge, 512px if the total exceeds 80 MB), writes them to `dist/vault/<category>/…`;
  4. writes `dist/vault-index.json`, the compact search index used by `vault.html` and the home page mini-search.
- `sharp` is the only npm dependency.

The build fails if any of the 3,825 icons fails to download/convert, or if the source count changes. When ccLeaf updates the library, set `VAULT_ALLOW_COUNT_CHANGE=1` to accept the new count (and update the "3,825" copy across the site).

## Project layout

```
index.html            Home: hero, process, work, PFPs, Vault teaser, Free Editing Pack, pricing, brief builder, reviews, about, YouTube/X/Behance sections, contact
vault.html            The Icon Vault: search, categories, pagination, preview dialog
licensing.html        Credits, usage notes, Minecraft disclaimer, corrections/takedowns
404.html              Custom not-found page (uses <base href="/">)
assets/css/styles.css Site design system and page styles
assets/js/ui.js       Header, mobile menu, copy buttons, toast, scroll reveal
assets/js/main.js     Home lightbox, commission brief builder, home Vault mini-search
assets/js/vault.js    Icon Vault browser logic
assets/img/           Portfolio artwork, PFPs, process art, avatars, brand marks, social thumbnails
assets/icons/         ~45 curated ccLeaf icons used for UI accents and home picks
assets/fonts/         Self-hosted WOFF2 fonts
scripts/build.mjs     Copies the site and calls the vault build
scripts/build-vault.mjs  Downloads/converts the icon library and writes the index
vercel.json           Build settings, clean URLs, cache and security headers
```

## Local development

Requires Node.js 20 or newer.

```bash
npm install
npm run build      # builds dist/ including the full icon vault (takes a few minutes)
npm run build:vault  # only rebuilds dist/vault + dist/vault-index.json
```

Serve `dist/` with any static server. Without running the build, the HTML/CSS/JS still work from the project root; the vault pages fall back to ccLeaf-hosted images until `vault-index.json` exists.

## Deploying

The GitHub repository is connected to Vercel (project `emixfg`, Hobby team `W`). Vercel runs `node scripts/build.mjs` and serves `dist/`. Pushing to `main` triggers a new production deployment. The production site is publicly viewable at <https://emixfg.vercel.app>; if deployment protection is ever enabled on the project, turn it off again so the link stays public.

The repo also has a public mirror at <https://github.com/Not4Pranav/EmixFG-Site> through the `site` remote. Push the same `main` commit to `origin` (private, Vercel deploy source) and `site` (public mirror) to keep both in sync.

## Content rules

- Brand name is always **EmixFG**.
- Portfolio artwork, PFPs, process images, review text and prices are carried over from the previous EmixFG portfolio.
- The site is independent. Keep the footer disclaimer and the `licensing.html` credits if you edit the layout:
  - "NOT AN OFFICIAL MINECRAFT PRODUCT OR SERVICE. NOT APPROVED BY OR ASSOCIATED WITH MOJANG OR MICROSOFT."
  - Minecraft icons are credited to ccLeaf Vault; artwork is © EmixFG and client work is portfolio use only.
- Third-party names (Discord, YouTube, Behance, X (Twitter), PayPal, Ko-fi, Spotify, Discord Nitro) appear as plain text links only, except the payment list's small PayPal, Ko-fi, Spotify and Discord brand marks, which identify those services. No third-party logo is used as site branding.
- The Free Editing Pack (`Emix_FG EDITING PACK PREMIUM.rar`, 691 MB) stays on Google Drive. The home-page `#pack` section links its direct download to `https://drive.usercontent.google.com/download?id=1dYIhTiriUN16NlxOB6eGSqpDMV9hB7Es&export=download&confirm=t`, with the Drive view page as fallback; the archive is not committed to this repo.

## Credits

- Artwork, portfolio copy and reviews: EmixFG.
- Minecraft icons: [ccLeaf Vault / McIcons](https://ccvaults.com). Underlying Minecraft imagery belongs to Mojang Synergies AB / Microsoft.
- Fonts: Bricolage Grotesque, Archivo and Instrument Serif (SIL Open Font License), via Fontsource.
- Payment brand marks: [Simple Icons](https://simpleicons.org) (CC0); PayPal, Ko-fi, Spotify and Discord marks remain trademarks of their respective owners.
