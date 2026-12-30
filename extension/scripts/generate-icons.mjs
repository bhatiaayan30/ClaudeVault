// Articulated by Ayan Bhatia

// Rasterize public/icons/icon.svg (+ Firefox theme_icons) into crisp PNG icons at every runtime and store size.
// Small sizes get optical tuning (no blur shadow, bolder strokes, stronger vault tray) for razor-sharp toolbar clarity.
//   node scripts/generate-icons.mjs
//   PREVIEW_PATH=/tmp/preview.png node scripts/generate-icons.mjs   (writes a light/dark toolbar contact sheet)
import { chromium } from 'playwright';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const output = resolve(root, 'public/icons');
const storeOutput = resolve(root, 'store-assets');
mkdirSync(storeOutput, { recursive: true });

const baseSvg = readFileSync(resolve(output, 'icon.svg'), 'utf8');
const lightSvg = readFileSync(resolve(output, 'icon-toolbar-light.svg'), 'utf8');
const darkSvg = readFileSync(resolve(output, 'icon-toolbar-dark.svg'), 'utf8');
const runtimeSizes = [16, 32, 48, 64, 96, 128];
const storeSizes = [300, 512];
const themeSizes = [16, 32];

function opticalSvg(size) {
  if (size <= 32) {
    // Strip micro-grain and rivets, thicken the cut-crystal rim & seal, and enlarge the starburst slightly for razor-sharp 16px/32px clarity.
    return baseSvg
      .replace('<rect class="glass-grain" width="512" height="512" filter="url(#m-grain)" style="mix-blend-mode:overlay"/>', '')
      .replace('class="corner-rivets"', 'class="corner-rivets" display="none"')
      .replace('class="starburst-group" filter="url(#m-drop)" transform="translate(256 256)"', 'class="starburst-group" transform="translate(256 256) scale(1.16)"')
      .replace('class="inner-seal" x="66" y="66" width="380" height="380" rx="82" fill="none" stroke="url(#m-seal)" stroke-width="5.5"', 'class="inner-seal" x="58" y="58" width="396" height="396" rx="86" fill="none" stroke="url(#m-seal)" stroke-width="11"')
      .replace('class="outer-rim" x="4" y="4" width="504" height="504" rx="110" fill="none" stroke="url(#m-outer-rim)" stroke-width="8"', 'class="outer-rim" x="4" y="4" width="504" height="504" rx="110" fill="none" stroke="url(#m-outer-rim)" stroke-width="13"');
  }
  return baseSvg;
}

const executablePath = process.env.CHROME_PATH && existsSync(process.env.CHROME_PATH) ? process.env.CHROME_PATH : undefined;
const browser = await chromium.launch(executablePath ? { executablePath } : {});

async function renderPng(svg, size, outPath) {
  const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
  await page.setContent(
    `<!doctype html><html><head><style>html,body{margin:0;padding:0;width:${size}px;height:${size}px;overflow:hidden;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style></head><body>${svg}</body></html>`,
  );
  await page.screenshot({ path: outPath, omitBackground: true });
  await page.close();
}

try {
  for (const size of runtimeSizes) {
    await renderPng(opticalSvg(size), size, resolve(output, `icon-${size}.png`));
  }
  for (const size of storeSizes) {
    await renderPng(baseSvg, size, resolve(storeOutput, `icon-${size}.png`));
  }
  for (const size of themeSizes) {
    await renderPng(lightSvg, size, resolve(output, `icon-light-${size}.png`));
    await renderPng(darkSvg, size, resolve(output, `icon-dark-${size}.png`));
  }

  if (process.env.PREVIEW_PATH) {
    const dataUrl = (p) => `data:image/png;base64,${readFileSync(p).toString('base64')}`;
    const bgs = ['#ffffff', '#f1f3f4', '#202124', '#0f172a'];
    const rows = bgs.map((bg) => {
      const imgs = runtimeSizes.map((s) => `<figure><img src="${dataUrl(resolve(output, `icon-${s}.png`))}" width="${s}" height="${s}"><figcaption>${s}px</figcaption></figure>`).join('');
      const ff = bg === '#ffffff' || bg === '#f1f3f4' ? 'light' : 'dark';
      const themeImgs = themeSizes.map((s) => `<figure><img src="${dataUrl(resolve(output, `icon-${ff}-${s}.png`))}" width="${s}" height="${s}"><figcaption>FF ${s}px</figcaption></figure>`).join('');
      const fg = ff === 'light' ? '#1f2937' : '#e5e7eb';
      return `<div class="strip" style="background:${bg};color:${fg}">${imgs}${themeImgs}<span class="label">${bg}</span></div>`;
    }).join('');
    const page = await browser.newPage({ viewport: { width: 920, height: 740 }, deviceScaleFactor: 2 });
    await page.setContent(`<!doctype html><html><head><style>
      body{margin:0;padding:24px;font:12px/1.3 system-ui,sans-serif;background:#e5e7eb;display:grid;gap:14px}
      .strip{display:flex;align-items:center;gap:20px;padding:18px 22px;border-radius:14px;box-shadow:0 2px 10px rgba(0,0,0,.08)}
      figure{margin:0;display:grid;justify-items:center;gap:6px}
      .label{margin-left:auto;font-family:monospace;opacity:.75}
    </style></head><body>${rows}</body></html>`);
    await page.screenshot({ path: process.env.PREVIEW_PATH });
    await page.close();
    console.log(`saved icon preview: ${process.env.PREVIEW_PATH}`);
  }

  console.log(`generated runtime icons: ${runtimeSizes.map((s) => `icon-${s}.png`).join(', ')} + theme_icons`);
  console.log(`generated store icons: ${storeSizes.map((s) => `store-assets/icon-${s}.png`).join(', ')}`);
} finally {
  await browser.close();
}
