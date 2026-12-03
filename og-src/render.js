// Renders og-src/og.html to assets/og.png (1200x630). Run from the repo root: node og-src/render.js
// The page loads Overpass, Overpass Mono and Newsreader from Google Fonts. If any of them fails to
// load (offline, blocked), the fallback fonts would give a wrong image, so this exits with an error
// and leaves the existing assets/og.png untouched.
const { chromium } = require('playwright');
const path = require('path');
const REQUIRED = ['Overpass', 'Overpass Mono', 'Newsreader'];
(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
    await page.goto('file://' + path.join(__dirname, 'og.html'), { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    const faces = await page.evaluate(() => [...document.fonts].map(f => ({ family: f.family.replace(/["']/g, ''), status: f.status })));
    const missing = REQUIRED.filter(fam => !faces.some(f => f.family === fam && f.status === 'loaded'));
    if (missing.length) {
      throw new Error('web fonts did not load: ' + missing.join(', ') + '. Check the network connection (fonts.googleapis.com, fonts.gstatic.com) and run again. assets/og.png was not changed.');
    }
    await page.screenshot({ path: path.join(__dirname, '..', 'assets', 'og.png') });
    console.log('wrote assets/og.png (fonts loaded: ' + REQUIRED.join(', ') + ')');
  } finally {
    await browser.close();
  }
})().catch(err => { console.error('render.js: ' + err.message); process.exit(1); });
