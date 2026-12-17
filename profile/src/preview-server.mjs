import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fixtures, productionCards } from './cards/index.mjs';
import { loadConfig } from './config.mjs';
import { loadData } from './github/dataset.mjs';
import { CARDS_DIR } from './paths.mjs';

const PAGE = fileURLToPath(new URL('./preview.html', import.meta.url));
const CARD_PATH = /^\/cards\/([a-z0-9-]+\.svg)$/;

/** Turns off the motion block, showing what a reduced-motion visitor sees. */
export const forceReducedMotion = (svg) =>
  svg.replaceAll('@media (prefers-reduced-motion:no-preference)', '@media not all');

/** Serves only the preview page, the card list and rendered SVGs, on loopback. */
export function startPreview({ port = 4173, cardsDir = CARDS_DIR } = {}) {
  const server = createServer(async (request, response) => {
    const send = (status, type, body) => {
      response.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' });
      response.end(body);
    };
    try {
      const url = new URL(request.url, 'http://localhost');
      if (url.pathname === '/') return send(200, 'text/html; charset=utf-8', await readFile(PAGE));
      if (url.pathname === '/api/cards') {
        const config = await loadConfig();
        const data = await loadData(undefined, { username: config.identity.username });
        const shown = url.searchParams.has('fixtures') ? fixtures : productionCards(config);
        const list = shown.map(({ name, size, alt, href }) =>
          ({ name, size, href, alt: typeof alt === 'function' ? alt(config, data) : alt }));
        return send(200, 'application/json', JSON.stringify(list));
      }
      const match = CARD_PATH.exec(url.pathname);
      if (match) {
        let svg = await readFile(join(cardsDir, match[1]), 'utf8');
        if (url.searchParams.get('motion') === 'reduce') svg = forceReducedMotion(svg);
        return send(200, 'image/svg+xml; charset=utf-8', svg);
      }
      return send(404, 'text/plain', 'Not found');
    } catch (error) {
      return send(error.code === 'ENOENT' ? 404 : 500, 'text/plain', 'Unavailable');
    }
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => {
      resolve({ server, url: `http://localhost:${server.address().port}/` });
    });
  });
}
