// Receives the trailer recording from the browser and writes it to disk.
//   node dev/trailer-server.mjs promo/final-version-trailer.webm
// The page (dev/trailer.js) POSTs MediaRecorder chunks to /chunk, then calls /done.
import { createServer } from 'node:http';
import { createWriteStream, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const out = resolve(process.argv[2] ?? 'promo/final-version-trailer.webm');
const port = Number(process.argv[3] ?? 8765);
mkdirSync(dirname(out), { recursive: true });

let file = createWriteStream(out);
let bytes = 0;
let chunks = 0;

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
  'Access-Control-Allow-Headers': '*',
};

createServer((req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, cors).end();
    return;
  }
  if (req.url === '/reset') {
    file.end();
    file = createWriteStream(out);
    bytes = chunks = 0;
    res.writeHead(200, cors).end('reset');
    return;
  }
  if (req.url === '/chunk' && req.method === 'POST') {
    req.on('data', (d) => {
      bytes += d.length;
      file.write(d);
    });
    req.on('end', () => {
      chunks++;
      res.writeHead(200, cors).end('ok');
    });
    return;
  }
  // Saves a still (used to inspect frames of the recording): POST /file?name=frame1.png
  if (req.url.startsWith('/file') && req.method === 'POST') {
    const name = (new URL(req.url, 'http://x').searchParams.get('name') ?? 'file.bin').replace(/[^\w.-]/g, '_');
    const dir = resolve(dirname(out), 'frames');
    mkdirSync(dir, { recursive: true });
    const parts = [];
    req.on('data', (d) => parts.push(d));
    req.on('end', () => {
      writeFileSync(resolve(dir, name), Buffer.concat(parts));
      res.writeHead(200, cors).end('ok');
    });
    return;
  }
  if (req.url === '/done') {
    file.end(() => {
      console.log(`saved ${out} (${chunks} chunks, ${(bytes / 1e6).toFixed(2)} MB)`);
      res.writeHead(200, cors).end(JSON.stringify({ out, bytes, chunks }));
    });
    return;
  }
  res.writeHead(200, cors).end(JSON.stringify({ out, bytes, chunks }));
}).listen(port, () => console.log(`trailer recorder listening on :${port}, writing to ${out}`));
