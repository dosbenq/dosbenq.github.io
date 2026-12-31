// Usage: node play.mjs TOKEN                 show the current report (waits if others are still deciding)
//        node play.mjs TOKEN '{"buy":{...}}'  send a decision, then wait for the next report
const [token, body] = process.argv.slice(2), base = 'http://127.0.0.1:4711/', end = Date.now() + 100000;
const call = async (path, opt) => { const r = await fetch(base + path + '?t=' + token, opt); return [r.status, await r.text()]; };
if (body) { const [s, t] = await call('decide', { method: 'POST', body }); if (s !== 200) { console.log(t); process.exit(1); } if (t) console.log(t); }
for (;;) {
  const [s, t] = await call('report');
  if (s !== 202) { console.log(t); break; }
  if (Date.now() > end) { console.log('The other factories are still deciding. Run the same command without a decision to keep waiting: node play.mjs ' + token); break; }
  await new Promise(r => setTimeout(r, 700));
}
