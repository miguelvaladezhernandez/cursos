import http from 'node:http';
import { createReadStream, promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export function createServer(directory = projectDirectory) {
  return http.createServer(async (request, response) => {
    try {
      const pathname = new URL(request.url, 'http://localhost').pathname;
      if (pathname === '/catalogo.json') {
        const catalogPath = path.join(directory, 'catalogo.json');
        const savedCatalog = await fs.readFile(catalogPath, 'utf8').catch((error) => {
          if (error.code === 'ENOENT') return null;
          throw error;
        });
        const entries = savedCatalog === null ? await fs.readdir(directory, { withFileTypes: true }) : [];
        const catalog = savedCatalog === null
          ? entries.map((entry) => ({ name: entry.name, type: entry.isFile() ? 'file' : 'dir' }))
          : JSON.parse(savedCatalog);
        response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
        response.end(JSON.stringify(catalog));
        return;
      }
      const relativePath = pathname === '/' ? 'index.html' : decodeURIComponent(pathname.slice(1));
      const filePath = path.resolve(directory, relativePath);
      if (!filePath.startsWith(directory + path.sep)) { response.writeHead(403).end(); return; }
      const extension = path.extname(filePath).toLowerCase();
      const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png' };
      const info = await fs.stat(filePath);
      if (!info.isFile()) { response.writeHead(404).end(); return; }
      response.writeHead(200, { 'Content-Type': types[extension] || 'application/octet-stream' });
      createReadStream(filePath).pipe(response);
    } catch (error) {
      response.writeHead(404).end('No encontrado');
    }
  });
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  createServer().listen(4173, '127.0.0.1', () => console.log('Vista previa: http://127.0.0.1:4173/'));
}
