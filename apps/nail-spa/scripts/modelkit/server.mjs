// Tiny static server for the headless GLB viewer.
import { MODELS_DIR } from './lib/paths.mjs';
import http from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const MOUNTS = [
  ['/three/', path.join(here, 'node_modules/three/')],
  ['/models/', `${MODELS_DIR}/`],
  ['/work/', path.join(here, 'work/')],
  ['/', path.join(here, 'viewer/')],
];
const TYPES = { '.js': 'text/javascript', '.html': 'text/html', '.glb': 'model/gltf-binary', '.png': 'image/png', '.json': 'application/json' };

export function startServer(port = 8799) {
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const mount = MOUNTS.find(([prefix]) => url.startsWith(prefix));
    const file = path.join(mount[1], url.slice(mount[0].length) || 'index.html');
    if (!existsSync(file) || statSync(file).isDirectory()) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
    createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(port, () => resolve(server)));
}
