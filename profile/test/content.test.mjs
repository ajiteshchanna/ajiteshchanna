import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import net from 'node:net';
import test from 'node:test';
import { footerCard, PUSH_COMMAND, PUSH_RESULT } from '../src/cards/footer.mjs';
import { productionCards } from '../src/cards/index.mjs';
import { PROJECT_HEIGHT, PROJECT_WIDTH } from '../src/cards/projects.mjs';
import { loadConfig } from '../src/config.mjs';
import { loadData } from '../src/github/dataset.mjs';
import { getIcon } from '../src/icons.mjs';
import { loadPortrait } from '../src/portrait.mjs';
import { forceReducedMotion, startPreview } from '../src/preview-server.mjs';
import { renderCards } from '../src/render-cards.mjs';
import { themes } from '../src/theme.mjs';
import { validateSvg } from '../src/validate-svg.mjs';

const config = await loadConfig();
const PORTRAIT = await loadPortrait();
const DATA = await loadData();
const cards = productionCards(config);
const outputs = await renderCards(config, { definitions: cards });
const svgOf = (name, theme = 'dark') => outputs.find((o) => o.file === `${name}-${theme}.svg`).svg;
const textsOf = (svg) => [...svg.matchAll(/<text [^>]*>([^<]*)<\/text>/g)].map((m) => m[1]
  .replaceAll('&apos;', "'").replaceAll('&quot;', '"').replaceAll('&gt;', '>').replaceAll('&lt;', '<').replaceAll('&amp;', '&'));
const sha = (value) => createHash('sha256').update(value.replace(/\r\n/g, '\n')).digest('hex');

test('production cards are in the agreed order', () => {
  assert.deepEqual(cards.map((c) => c.name), [
    'header', 'about', 'stack', 'stats', 'languages', 'streak', 'projects',
    'project-spidey-store', 'project-securedocai', 'project-attendanceiq', 'project-thyrolensai',
    'link-portfolio', 'link-linkedin', 'link-github', 'link-email', 'footer',
  ]);
});

test('all cards are valid, self-contained and uniquely identified', async () => {
  assert.equal(outputs.length, cards.length * 2);
  for (const { file, svg } of outputs) assert.deepEqual(await validateSvg(svg), [], file);
  for (const pattern of [/\sid="([^"]+)"/g, /@keyframes ([\w-]+)/g]) {
    const names = outputs.flatMap(({ svg }) => [...svg.matchAll(pattern)].map((m) => m[1]));
    assert.equal(new Set(names).size, names.length);
  }
});

test('the stack shows all 16 tools in order, each with its own logo', () => {
  assert.deepEqual(config.stack, [
    'Python', 'Java', 'TypeScript', 'SQL', 'TensorFlow', 'Hugging Face', 'LangChain', 'FAISS',
    'FastAPI', 'React', 'Next.js', 'Tailwind CSS', 'PostgreSQL', 'MongoDB', 'Docker', 'Power BI',
  ]);
  assert.deepEqual(textsOf(svgOf('stack')).slice(-16), config.stack);
  for (const name of config.stack) assert.notEqual(getIcon(name).source, 'fallback', name);
  assert.deepEqual(config.stack.filter((n) => getIcon(n).source === 'custom'), ['Java', 'SQL', 'FAISS', 'Power BI']);
});

test('a tool without a logo gets the fallback mark', async () => {
  assert.equal(getIcon('COBOL').source, 'fallback');
  assert.equal(getIcon('constructor').source, 'fallback');
  const changed = structuredClone(config);
  changed.stack[0] = 'COBOL';
  const [{ svg }] = await renderCards(changed, { definitions: [cards[2]] });
  assert.deepEqual(await validateSvg(svg), []);
  assert.ok(svg.includes(getIcon('COBOL').paths[0]));
});

test('project cards use the verified repositories, languages and tags', () => {
  const projects = cards.filter((c) => c.name.startsWith('project-'));
  assert.deepEqual(projects.map((c) => c.href), [
    'https://github.com/ajiteshchanna/Spidey-Store',
    'https://github.com/ajiteshchanna/SecureDocSLMAI',
    'https://github.com/ajiteshchanna/smart-attendance-system',
    'https://github.com/ajiteshchanna/ThyroLensAI',
  ]);
  assert.deepEqual(config.projects.map((p) => p.card.language),
    ['JavaScript', 'Python', 'JavaScript', 'Jupyter Notebook']);
  config.projects.forEach((project, i) => {
    const svg = svgOf(projects[i].name);
    assert.match(svg, new RegExp(`viewBox="0 0 ${PROJECT_WIDTH} ${PROJECT_HEIGHT}"`));
    const text = textsOf(svg).join(' ');
    for (const part of [project.name, project.card.description, project.card.language, ...project.card.tags]) {
      assert.ok(text.includes(part), `${project.name}: ${part}`);
    }
    assert.doesNotMatch(text, /stars?\b|forks?\b|downloads?\b/i);
  });
});

test('the full ThyroLensAI disclaimer is kept and shown', () => {
  const full = 'Research prototype; not clinically validated or intended for standalone diagnosis.';
  assert.equal(config.projects[3].disclaimer, full);
  assert.ok(textsOf(svgOf('project-thyrolensai')).join(' ').includes(full));
  assert.ok(cards.find((c) => c.name === 'project-thyrolensai').alt.includes(full));
});

test('there are exactly four social links, with no X or Instagram', () => {
  const social = cards.filter((c) => c.name.startsWith('link-'));
  assert.deepEqual(social.map((c) => [c.alt, c.href]), [
    ['Portfolio', 'https://www.ajiteshchanna.dev/'],
    ['LinkedIn', 'https://linkedin.com/in/ajiteshchanna'],
    ['GitHub', 'https://github.com/ajiteshchanna'],
    ['Email', 'mailto:ac.ajiteshchanna@gmail.com'],
  ]);
  for (const card of social) assert.ok(textsOf(svgOf(card.name)).includes(card.alt));
  assert.doesNotMatch(cards.map((c) => c.href).join(' '), /x\.com|instagram/);
});

test('no SVG contains a link; links are added by the page', () => {
  for (const { file, svg } of outputs) assert.doesNotMatch(svg, /<a[\s>]|\shref=/, file);
});

test('the footer shows the command, result and tagline', () => {
  const text = textsOf(svgOf('footer'));
  for (const line of [PUSH_COMMAND, PUSH_RESULT, 'Building systems. Telling stories. Learning in public.']) {
    assert.ok(text.includes(line), line);
  }
  assert.ok(footerCard.draw({ theme: themes.dark, config }).timeline.finishedShare >= 0.75 - 1e-9);
});

test('every card animates on the 12s loop and is complete for 75-80% of it', () => {
  for (const definition of cards) {
    const { timeline } = definition.draw({ theme: themes.dark, config, portrait: PORTRAIT, data: DATA });
    assert.equal(timeline.duration, 12, definition.name);
    assert.ok(timeline.finishedShare >= 0.75 - 1e-9 && timeline.finishedShare <= 0.8, definition.name);
  }
});

test('reduced motion removes every animation and leaves nothing hidden', () => {
  for (const { file, svg } of outputs) {
    assert.match(svg, /@media \(prefers-reduced-motion:no-preference\)/, file);
    const still = forceReducedMotion(svg);
    assert.doesNotMatch(still, /prefers-reduced-motion/, file);
    // Outside the motion block, only decoration may start transparent.
    const hidden = still.match(/<(?!g opacity="0" class=)\w+ [^>]*opacity="0"/g);
    assert.equal(hidden, null, file);
  }
});

test('rendering is deterministic and needs no network', async (t) => {
  const refuse = () => { throw new Error('network access attempted'); };
  t.mock.method(globalThis, 'fetch', refuse);
  t.mock.method(net.Socket.prototype, 'connect', refuse);
  assert.deepEqual(await renderCards(config, { definitions: cards }), outputs);
});

test('every approved card is unchanged', async (t) => {
  const approved = JSON.parse(await readFile(new URL('./approved.json', import.meta.url), 'utf8'));
  const inputs = sha(JSON.stringify([config, PORTRAIT]));
  if (inputs !== approved.inputs) return t.skip('card content was edited; re-approve the hashes');
  assert.equal(Object.keys(approved.files).length, 26);
  for (const [file, hash] of Object.entries(approved.files)) {
    assert.equal(sha(outputs.find((o) => o.file === file).svg), hash, file);
  }
});

test('the backup of the original README is intact', async () => {
  const original = 'b1959fd1e7558a1fad62092de9b7989c42431ecca20aba33dd0522b389731260';
  assert.equal(sha(await readFile(new URL('../../backup/README.original.md', import.meta.url), 'utf8')), original);
});

test('the preview serves every card with its link', async (t) => {
  const { server, url } = await startPreview({ port: 0 });
  t.after(() => server.close());
  const list = await (await fetch(`${url}api/cards`)).json();
  assert.deepEqual(list.map((c) => [c.name, c.href ?? undefined]), cards.map((c) => [c.name, c.href]));
});


