// Reads the small binary files in data/: a JSON header, then plain arrays. Works in the browser and in Node.
const TYPES = { uint8: Uint8Array, int8: Int8Array, uint16: Uint16Array, int16: Int16Array, uint32: Uint32Array, int32: Int32Array, float32: Float32Array };
const inBrowser = typeof window !== 'undefined' || typeof importScripts !== 'undefined';

async function bytes(url) {
  if (!inBrowser) {
    const { readFile } = await import('node:fs/promises'), { gunzipSync } = await import('node:zlib');
    const b = gunzipSync(await readFile(url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
  }
  const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`);
  const raw = await r.arrayBuffer(), head = new Uint8Array(raw, 0, 2);
  if (head[0] !== 0x1f || head[1] !== 0x8b) return raw;              // the host already unpacked it
  return new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

export async function load(url) {
  const buf = await bytes(url), n = new Uint32Array(buf, 0, 1)[0];
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), base = 4 + n, out = { meta: head.meta };
  for (const [k, [type, at, len]] of Object.entries(head.arrays)) out[k] = new TYPES[type](buf, base + at, len);
  return out;
}
