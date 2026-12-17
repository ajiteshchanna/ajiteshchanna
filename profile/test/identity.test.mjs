import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import fsPromises from 'node:fs/promises';
import net from 'node:net';
import { syncBuiltinESMExports } from 'node:module';
import test from 'node:test';
import sharp from 'sharp';
import { aboutCard, decorativeHash } from '../src/cards/about.mjs';
import { headerCard } from '../src/cards/header.mjs';
import { productionCards } from '../src/cards/index.mjs';
import { loadConfig } from '../src/config.mjs';
import { AVATAR_PATH } from '../src/paths.mjs';
import { GLYPH_HEIGHT, GLYPH_WIDTH, glyphs, layoutWord } from '../src/pixelfont.mjs';
import { buildPortraitGrid, loadPortrait, validatePortrait } from '../src/portrait.mjs';
import { renderCards } from '../src/render-cards.mjs';
import { themes } from '../src/theme.mjs';
import { validateSvg } from '../src/validate-svg.mjs';

const config = await loadConfig();
const portrait = await loadPortrait();
const identity = [headerCard, aboutCard];
const outputs = await renderCards(config, { definitions: identity });
const svgOf = (file) => outputs.find((o) => o.file === file).svg;

/** A synthetic "photo": a dark disc with a lighter centre on white. */
const synthetic = () => sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200">'
  + '<rect width="200" height="200" fill="#fff"/><circle cx="100" cy="100" r="70" fill="#333"/>'
  + '<circle cx="100" cy="100" r="30" fill="#fff"/></svg>')).png().toBuffer();
const settings = { ...config.portrait, crop: { left: 0, top: 0, size: 200 } };

test('committed portrait grid is 40x40 with valid shades', () => {
  assert.deepEqual(validatePortrait(portrait), []);
  assert.equal(portrait.rows.length, 40);
  assert.ok(portrait.rows.every((row) => row.length === 40));
  const used = new Set(portrait.rows.join(''));
  for (const shade of '0123456.') assert.ok(used.has(shade), `shade ${shade} unused`);
});

test('invalid grids are rejected', () => {
  const bad = structuredClone(portrait);
  bad.rows[0] = '9'.repeat(40);
  assert.notDeepEqual(validatePortrait(bad), []);
  assert.notDeepEqual(validatePortrait({ size: 40, shades: 7, rows: [] }), []);
});

test('portrait processing is deterministic and only removes connected background', async () => {
  const input = await synthetic();
  const first = await buildPortraitGrid(input, settings);
  assert.deepEqual(await buildPortraitGrid(input, settings), first);
  assert.equal(first.rows[0][0], '.', 'corner is background');
  assert.notEqual(first.rows[20][20], '.', 'enclosed white is kept, not treated as background');
});

test('committed grid matches the local photo and settings', { skip: !existsSync(AVATAR_PATH) }, async () => {
  assert.deepEqual(await buildPortraitGrid(AVATAR_PATH, config.portrait), portrait);
});

test('cards render without the original photo or a network', async (t) => {
  const read = fsPromises.readFile;
  t.mock.method(fsPromises, 'readFile', (path, ...rest) => {
    if (String(path).includes('avatar')) throw new Error('the photo was read');
    return read(path, ...rest);
  });
  syncBuiltinESMExports();
  t.after(() => { t.mock.restoreAll(); syncBuiltinESMExports(); });
  const refuse = () => { throw new Error('network access attempted'); };
  t.mock.method(globalThis, 'fetch', refuse);
  t.mock.method(net.Socket.prototype, 'connect', refuse);
  assert.deepEqual(await renderCards(config, { definitions: identity }), outputs);
});

test('pixel glyphs are 5x7 and distinct', () => {
  for (const [letter, rows] of Object.entries(glyphs)) {
    assert.equal(rows.length, GLYPH_HEIGHT, letter);
    assert.ok(rows.every((r) => new RegExp(`^[.#]{${GLYPH_WIDTH}}$`).test(r)), letter);
  }
  assert.equal(new Set(Object.values(glyphs).map((r) => r.join())).size, 26);
});

test('AJITESH is laid out with the right letter shapes', () => {
  const { columns, lit } = layoutWord('AJITESH');
  assert.equal(columns, 41);
  const picture = Array.from({ length: 7 }, (_, row) =>
    Array.from({ length: columns }, (_, column) =>
      (lit.some((c) => c.row === row && c.column === column) ? '#' : '.')).join(''));
  assert.deepEqual(picture, [
    '.###....###.#####.#####.#####..####.#...#',
    '#...#....#....#.....#...#.....#.....#...#',
    '#...#....#....#.....#...#.....#.....#...#',
    '#####....#....#.....#...####...###..#####',
    '#...#....#....#.....#...#.........#.#...#',
    '#...#.#..#....#.....#...#.........#.#...#',
    '#...#..##...#####...#...#####.####..#...#',
  ]);
  assert.throws(() => layoutWord('A1'), /No pixel glyph/);
});

test('header and about are valid, correctly sized and in order', async () => {
  assert.deepEqual(productionCards(config).slice(0, 2).map((c) => c.name), ['header', 'about']);
  for (const { file, svg } of outputs) assert.deepEqual(await validateSvg(svg), [], file);
  for (const theme of ['dark', 'light']) {
    assert.match(svgOf(`header-${theme}.svg`), /viewBox="0 0 1280 420"/);
  }
});

test('header draws one square per portrait cell that is not background', () => {
  const filled = portrait.rows.join('').replaceAll('.', '').length;
  const squares = svgOf('header-dark.svg').match(/<rect [^>]*width="7\.8"[^>]*>/g);
  assert.equal(squares.length, 1600 + filled);
  assert.ok(squares.filter((s) => s.includes(`fill="${themes.dark.portraitEmpty}"`)).length === 1600);
});

test('ids, class names and font families do not collide between cards', () => {
  const ids = outputs.flatMap(({ svg }) => [...svg.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
  assert.equal(new Set(ids).size, ids.length);
  const names = outputs.flatMap(({ svg }) => [...svg.matchAll(/@keyframes ([\w-]+)/g)].map((m) => m[1]));
  assert.equal(new Set(names).size, names.length);
});

test('decoration is hidden in the static and reduced-motion picture', () => {
  const header = svgOf('header-dark.svg');
  const decorative = header.match(/<g opacity="0" class="[^"]+">/g);
  assert.ok(decorative.length > 40);
  // Nothing else may be hidden outside the motion block.
  assert.equal(header.match(/opacity="0"/g).length, decorative.length);
  assert.equal(header.replace(/<style>[\s\S]*<\/style>/, '').match(/display="none"|visibility="hidden"/), null);
});

test('about hashes are deterministic seven-character hex', () => {
  const entry = config.about.log[0];
  assert.match(decorativeHash(entry), /^[0-9a-f]{7}$/);
  assert.equal(decorativeHash(entry), decorativeHash({ ...entry }));
  assert.notEqual(decorativeHash(entry), decorativeHash(config.about.log[1]));
  for (const e of config.about.log) assert.ok(svgOf('about-light.svg').includes(`>${decorativeHash(e)}<`));
});

test('about shows exactly the configured entries, newest marked as HEAD', () => {
  assert.deepEqual(config.about.log.map((e) => e.date), ['Present', 'Aug 2026', '2025', 'Ongoing', 'Ongoing']);
  const svg = svgOf('about-dark.svg');
  for (const { message } of config.about.log) assert.ok(svg.includes(`>${message.replace('&', '&amp;')}<`));
  assert.equal(svg.split('(HEAD -&gt; main)').length, 2);
});

test('an about entry that would overflow is refused', () => {
  const long = structuredClone(config);
  long.about.log[0].message = 'x'.repeat(100);
  assert.throws(() => aboutCard.draw({ theme: themes.dark, config: long }), /too long/);
});
