// Development server: plain HTTP on localhost, and HTTPS on the local network so a phone can use its camera
// (browsers allow the camera only over https). Run from the repository folder: node tools/serve.js [http port] [https port]
const fs = require('fs'), path = require('path'), http = require('http'), https = require('https'), os = require('os');
const root = path.join(__dirname, '..');
const PORT = +process.argv[2] || 8080, TLS_PORT = +process.argv[3] || 8443;   
const types = { '.html': 'text/html', '.js': 'application/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.md': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml', '.css': 'text/css' };

function handler(req, res) {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/') p = '/index.html';
  if (p.startsWith('/cert/') || p.split('/').some(seg => seg.startsWith('.'))) { res.writeHead(404); return res.end('not found'); }   // never serve the key or dotfiles
  const file = path.normalize(path.join(root, p));
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end('not found'); }
  res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
  fs.createReadStream(file).pipe(res);
}

const lan = Object.values(os.networkInterfaces()).flat().find(i => i.family === 'IPv4' && !i.internal)?.address || 'localhost';
http.createServer(handler).listen(PORT, () => console.log('http  → http://localhost:' + PORT + '  (laptop)'));
const cert = path.join(root, 'cert'), key = path.join(cert, 'key.pem'), crt = path.join(cert, 'cert.pem');
if (fs.existsSync(key) && fs.existsSync(crt)) {
  https.createServer({ key: fs.readFileSync(key), cert: fs.readFileSync(crt) }, handler)
    .listen(TLS_PORT, '0.0.0.0', () => console.log('https → https://' + lan + ':' + TLS_PORT + '  (phone, same Wi-Fi; accept the self-signed certificate warning)'));
} else console.log('no cert/ folder: HTTPS disabled. Run tools/make-cert.sh first.');
