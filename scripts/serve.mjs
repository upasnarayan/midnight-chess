import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';

const root = resolve('dist');
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.txt': 'text/plain', '.wasm': 'application/wasm' };
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    const path = resolve(root, `.${decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname)}`);
    if (!path.startsWith(root + sep)) {
      res.writeHead(403).end('Forbidden');
      return;
    }
    const contents = await readFile(path);
    const type = types[extname(path)] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': type.startsWith('text/') ? `${type}; charset=utf-8` : type });
    res.end(contents);
  } catch (error) {
    res.writeHead(error.code === 'ENOENT' ? 404 : 500).end('Unable to serve this file');
    if (error.code !== 'ENOENT') console.error(error);
  }
});
server.listen(Number(process.env.PORT || 4173), '127.0.0.1', () => {
  console.log(`Midnight Chess: http://127.0.0.1:${server.address().port}`);
});
