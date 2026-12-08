// Run from repo root: node resume-src/render.js
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

(async () => {
  const src = path.resolve(__dirname, 'resume.html');
  const out = path.resolve(__dirname, '..', 'assets', 'Aditya_Aggarwal_Resume.pdf');
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto('file://' + src, { waitUntil: 'load' });
  await page.pdf({ path: out, format: 'Letter', printBackground: true, preferCSSPageSize: true });
  await browser.close();
  const buf = fs.readFileSync(out).toString('latin1');
  const pages = (buf.match(/\/Type\s*\/Page[^s]/g) || []).length;
  if (pages !== 1) {
    console.error(`FAIL: PDF has ${pages} pages (expected 1)`);
    process.exit(1);
  }
  console.log(`OK: wrote ${out} (1 page)`);
})().catch(e => { console.error(e); process.exit(1); });
