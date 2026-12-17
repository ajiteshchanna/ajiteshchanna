import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import net from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { productionCards } from '../src/cards/index.mjs';
import { loadConfig } from '../src/config.mjs';
import { loadData } from '../src/github/dataset.mjs';
import { README_PATH } from '../src/paths.mjs';
import { buildReadme, checkReadme, writeReadme } from '../src/readme.mjs';

const config = await loadConfig();
const data = await loadData();
const readme = (await readFile(README_PATH, 'utf8')).replace(/\r\n/g, '\n');
const root = fileURLToPath(new URL('../../', import.meta.url));
const cards = productionCards(config);
const attr = (tag, name) => new RegExp(` ${name}="([^"]*)"`).exec(tag)?.[1];
const pictures = [...readme.matchAll(/(?:<a href="([^"]+)">)?<picture>(.*?)<\/picture>/g)]
  .map(([, href, inner]) => ({ href, sources: inner.match(/<source [^>]*>/g), img: inner.match(/<img [^>]*>/)[0] }));
const nameOf = (picture) => /cards\/(.+)-light\.svg/.exec(attr(picture.img, 'src'))[1];

test('the committed README is exactly what the generator produces, from real data', async () => {
  assert.equal(data.sample, undefined);
  assert.equal(readme, buildReadme(config, data));
  assert.equal(buildReadme(config, data), buildReadme(structuredClone(config), structuredClone(data)));
  assert.deepEqual(await checkReadme(), []);
  assert.doesNotMatch(readme, /sample data/i);
});

test('generation needs no network or token, and a stale README is reported', async (t) => {
  const refuse = () => { throw new Error('network access attempted'); };
  t.mock.method(globalThis, 'fetch', refuse);
  t.mock.method(net.Socket.prototype, 'connect', refuse);
  const dir = await mkdtemp(join(tmpdir(), 'readme-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, 'README.md');
  await writeReadme({ path, config });
  assert.equal(await readFile(path, 'utf8'), readme);
  await writeFile(path, `${readme}edited\n`);
  assert.equal((await checkReadme({ path, config })).length, 1);
});

test('every card appears once, in order, with both themes and existing files', () => {
  assert.deepEqual(pictures.map(nameOf), cards.map((c) => c.name));
  for (const picture of pictures) {
    const name = nameOf(picture);
    assert.deepEqual(picture.sources.map((s) => [attr(s, 'media'), attr(s, 'srcset')]), [
      ['(prefers-color-scheme: dark)', `profile/cards/${name}-dark.svg`],
      ['(prefers-color-scheme: light)', `profile/cards/${name}-light.svg`],
    ]);
    for (const theme of ['dark', 'light']) assert.ok(existsSync(join(root, `profile/cards/${name}-${theme}.svg`)), name);
    assert.ok(attr(picture.img, 'alt').length > 3, name);
  }
});

test('only project and social cards are links, each to its own target', () => {
  assert.deepEqual(pictures.map((p) => p.href), cards.map((c) => c.href));
  assert.equal(pictures.filter((p) => p.href).length, 8);
});

test('rows: stats beside languages, projects 2×2, four social cards together', () => {
  const rows = [...readme.matchAll(/<p align="center">\n(.*?)\n<\/p>/gs)]
    .map(([, block]) => block.split('\n').map((line) => /cards\/(.+?)-dark\.svg/.exec(line)[1]));
  assert.deepEqual(rows, [
    ['header'], ['about'], ['stack'], ['stats', 'languages'], ['streak'], ['projects'],
    ['project-spidey-store', 'project-securedocai'], ['project-attendanceiq', 'project-thyrolensai'],
    ['link-portfolio', 'link-linkedin', 'link-github', 'link-email'], ['footer'],
  ]);
});

test('layout uses only plain HTML attributes, no CSS or width queries', () => {
  assert.doesNotMatch(readme, /<style|<script|\sstyle=|\sclass=|max-width|min-width/i);
  for (const picture of pictures) {
    const { size } = cards.find((c) => c.name === nameOf(picture));
    assert.equal(attr(picture.img, 'width'), { full: '100%', half: '414', quarter: '23%' }[size]);
  }
});

test('the collapsible sections follow the footer and keep the information', () => {
  const titles = [...readme.matchAll(/<summary><b>(.+?)<\/b><\/summary>/g)].map((m) => m[1]);
  assert.deepEqual(titles, ['About me', 'Education', 'Experience', 'Project details', 'Currently building',
    'Leadership and recognition', 'Certifications', 'Engineering philosophy', 'Creative interests',
    'Technical skills', 'Contact information']);
  assert.ok(readme.indexOf('<details>') > readme.indexOf('cards/footer-dark.svg'));
  assert.equal(readme.split('<details>').length, readme.split('</details>').length);
  assert.equal(readme.split('</summary>\n\n').length - 1, titles.length, 'Markdown needs a blank line');
  for (const text of [
    config.identity.education,
    ...config.experience.flatMap((e) => [e.organization, e.period, ...e.highlights]),
    ...config.projects.flatMap((p) => [p.description, p.stack.join(' · '), p.disclaimer].filter(Boolean)),
    ...config.currentlyBuilding.map((p) => p.description),
    ...config.leadership.map((l) => l.detail),
    ...config.certifications.map((c) => c.title),
    ...config.engineeringPhilosophy, ...config.creative.interests,
    ...Object.values(config.technicalSkills).flat(),
  ]) assert.ok(readme.includes(text), text);
});

test('no badges, unverified links or hand-typed statistics', () => {
  assert.doesNotMatch(readme, /shields\.io|x\.com|instagram|github\.com\/ajiteshchanna\/(WrappedIT|GeetKaar)/i);
  const urls = [...readme.matchAll(/(?:href="|\]\()((?:https?|mailto):[^")]+)/g)].map((m) => m[1]);
  const allowed = new Set([...config.social, ...config.projects, ...config.currentlyBuilding].map((e) => e.url));
  assert.ok(urls.length > 0);
  for (const url of urls) assert.ok(allowed.has(url), url);
  // Numbers from GitHub appear only in alt text, which is regenerated with the cards.
  const prose = readme.replace(/<p align="center">.*?<\/p>/gs, '');
  assert.doesNotMatch(prose, /\d[\d,]* (contributions|commits|repositories|stars|followers)/i);
});
