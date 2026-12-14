import { promises as fs } from 'node:fs';
import path from 'node:path';

const destination = 'publicacion';
await fs.rm(destination, { recursive: true, force: true });
await fs.mkdir(destination, { recursive: true });
const entries = await fs.readdir('.', { withFileTypes: true });
for (const entry of entries) {
  if (entry.isFile() && /\.html?$/i.test(entry.name)) {
    await fs.copyFile(entry.name, path.join(destination, entry.name));
  }
}
await fs.cp('assets', path.join(destination, 'assets'), { recursive: true });

const catalog = entries.filter((entry) => entry.isFile() && /\.html?$/i.test(entry.name)).map((entry) => ({ name: entry.name, type: 'file' }));
await fs.writeFile(path.join(destination, 'catalogo.json'), JSON.stringify(catalog));
