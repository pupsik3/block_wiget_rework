import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname } from 'node:path';

const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
};

const sceneFiles = new Set(['/index.html', '/editor.css', '/editor.js', '/magnets.js', '/rotation.js', '/iteration-2.html', '/editor-iteration-2.css', '/editor-iteration-2.js', '/magnets-iteration-2.js', '/rotation-iteration-2.js', '/scenario.css']);
const localAsset = /^\/(?:assets\/[a-f0-9]+\.(?:png|svg)|Fonts\/(?:Inter|cbuc-icons)\/[a-zA-Z0-9-]+\.ttf)$/;
const localRecording = /^\/assets\/[a-zA-Z0-9_-]+\.(?:mp4|webm)$/;

const server = createServer(async (request, response) => {
  const { pathname } = new URL(request.url, 'http://127.0.0.1');
  const path = pathname === '/' ? '/index.html' : pathname;

  if (!sceneFiles.has(path) && !localAsset.test(path) && !localRecording.test(path)) {
    response.writeHead(404).end();
    return;
  }

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }

  const file = new URL(`.${path}`, import.meta.url);
  const info = await stat(file).catch(() => null);
  if (!info?.isFile()) {
    response.writeHead(404).end();
    return;
  }

  response.writeHead(200, { 'Content-Type': contentTypes[extname(path)], 'Content-Length': info.size });
  if (request.method === 'HEAD') response.end();
  else createReadStream(file).on('error', () => response.destroy()).pipe(response);
});

server.listen(4173, '127.0.0.1', () => console.log('http://127.0.0.1:4173/'));
