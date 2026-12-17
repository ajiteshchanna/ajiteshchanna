import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import net from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fixtures, productionCards } from '../src/cards/index.mjs';
import { loadConfig } from '../src/config.mjs';
import { textWidth, wrapText } from '../src/font.mjs';
import { forceReducedMotion, startPreview } from '../src/preview-server.mjs';
import { seededRandom } from '../src/random.mjs';
import { renderCards, writeCards } from '../src/render-cards.mjs';
import { createCard, gridLayout } from '../src/svg.mjs';
import { themes } from '../src/theme.mjs';
import { validateSvg } from '../src/validate-svg.mjs';

const config = await loadConfig();
const cards = productionCards(config);
const outputs = await renderCards(config);

test('seeded randomness repeats and depends on the seed', () => {
  const take = (seed) => { const r = seededRandom(seed); return [r(), r(), r()]; };
  assert.deepEqual(take('a'), take('a'));
  assert.notDeepEqual(take('a'), take('b'));
  assert.ok(take('a').every((n) => n >= 0 && n < 1));
});

test('layout and text helpers', () => {
  const cells = gridLayout({ x: 0, y: 0, columns: 2, count: 3, cell: 10, gap: 2 });
  assert.deepEqual(cells.map((c) => [c.x, c.y]), [[0, 0], [12, 0], [0, 12]]);
  assert.equal(textWidth('abcd', 10), 24);
  assert.deepEqual(wrapText('one two three', 10, 48), ['one two', 'three']);
  assert.deepEqual(wrapText('abcdefghij', 10, 24), ['abcd', 'efgh', 'ij']);
});

test('ids are unique per card and theme', () => {
  const make = (name, theme) => createCard({ name, theme, width: 10, height: 10, title: 't' });
  const uids = [make('a', themes.dark), make('a', themes.light), make('b', themes.dark)].map((c) => c.uid);
  assert.equal(new Set(uids).size, 3);
  const card = make('a', themes.dark);
  assert.notEqual(card.id(), card.id());
});

test('every card renders in both themes as valid, self-contained SVG', async () => {
  assert.equal(outputs.length, (cards.length + fixtures.length) * 2);
  for (const { file, svg } of outputs) {
    assert.deepEqual(await validateSvg(svg), [], file);
    assert.match(svg, /data:font\/woff2;base64,/);
    assert.match(svg, /@keyframes/);
  }
});

test('the validator rejects broken or external content', async () => {
  const good = outputs[0].svg;
  for (const bad of [
    good.replace('</svg>', ''),
    good.replace('</svg>', '<script>1</script></svg>'),
    good.replace('</svg>', '<rect onload="x()"/></svg>'),
    good.replace('</svg>', '<use href="https://example.com/a.svg"/></svg>'),
    good.replace('</style>', '.x{fill:url(https://example.com/a)}</style>'),
  ]) {
    assert.notDeepEqual(await validateSvg(bad), []);
  }
});

test('identical inputs give identical output', async () => {
  assert.deepEqual(await renderCards(config), outputs);
});

test('rendering needs no network', async (t) => {
  const refuse = () => { throw new Error('network access attempted'); };
  t.mock.method(globalThis, 'fetch', refuse);
  t.mock.method(net.Socket.prototype, 'connect', refuse);
  const dir = await mkdtemp(join(tmpdir(), 'cards-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await writeCards({ outDir: dir, config });
  assert.equal((await readdir(dir)).length, (cards.length + fixtures.length) * 2);
});

test('reduced-motion variant disables the motion block', () => {
  for (const { svg } of outputs) assert.doesNotMatch(forceReducedMotion(svg), /prefers-reduced-motion/);
});

test('preview server serves cards and nothing else', async (t) => {
  const { server, url } = await startPreview({ port: 0 });
  t.after(() => server.close());
  assert.equal((await fetch(url)).status, 200);
  assert.equal((await (await fetch(`${url}api/cards`)).json()).length, cards.length);
  for (const path of ['avatar.webp', 'cards/..%2Favatar.webp', 'cards/%2e%2e/config.json', '.env']) {
    assert.equal((await fetch(url + path)).status, 404, path);
  }
});
