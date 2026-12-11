// Records the demo animation: serves the repository, and saves the frames that tools/demo/demo.html?record=1 posts.
// Run: node tools/demo/record.js <frames dir> [port], open http://localhost:<port>/tools/demo/demo.html?record=1,
// then: tools/demo/encode.sh <frames dir>
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', '..'), out = process.argv[2], port = +process.argv[3] || 8095;
if (!out) { console.error('usage: node tools/demo/record.js <frames dir> [port]'); process.exit(1); }
fs.mkdirSync(out, { recursive: true });
const types = { '.html': 'text/html', '.js': 'application/javascript', '.svg': 'image/svg+xml' };
http.createServer((req, res) => {
  const u = new URL(req.url, 'http://localhost');
  if (req.method === 'POST') {
    const chunks = []; req.on('data', c => chunks.push(c));
    req.on('end', () => {
      if (u.pathname === '/frame') fs.writeFileSync(path.join(out, 'f' + String(+u.searchParams.get('i')).padStart(5, '0') + '.png'), Buffer.concat(chunks));
      if (u.pathname === '/done') fs.writeFileSync(path.join(out, 'DONE'), Buffer.concat(chunks));
      res.end('ok');
    });
    return;
  }
  let p = decodeURIComponent(u.pathname); if (p === '/') p = '/index.html';
  const f = path.normalize(path.join(root, p));
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
  fs.createReadStream(f).pipe(res);
}).listen(port, '127.0.0.1', () => console.log('recorder: http://localhost:' + port + '/tools/demo/demo.html?record=1'));
