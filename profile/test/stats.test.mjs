import assert from 'node:assert/strict';
import net from 'node:net';
import test from 'node:test';
import { languagesCard } from '../src/cards/languages.mjs';
import { SAMPLE_LABEL } from '../src/cards/sample-badge.mjs';
import { statsCard } from '../src/cards/stats.mjs';
import { streakCard, streakRange } from '../src/cards/streak.mjs';
import { loadConfig } from '../src/config.mjs';
import { sampleDataset } from '../src/github/sample.mjs';
import {
  allocate, calendarLayout, languageShares, streaks, towerBlocks, weekday,
} from '../src/metrics.mjs';
import { forceReducedMotion } from '../src/preview-server.mjs';
import { renderCards } from '../src/render-cards.mjs';
import { themes } from '../src/theme.mjs';
import { validateSvg } from '../src/validate-svg.mjs';

const config = await loadConfig();
const definitions = [statsCard, languagesCard, streakCard];
const DAY = 86_400_000;

/** Consecutive days from a start date, with counts given as a list. */
const series = (start, counts) => counts.map((count, i) =>
  [new Date(Date.parse(start) + i * DAY).toISOString().slice(0, 10), count, count ? 1 : 0]);

const realData = (overrides = {}) => {
  const data = sampleDataset();
  delete data.sample;
  return {
    ...data,
    source: 'github-graphql',
    username: config.identity.username,
    fetchedAt: '2026-01-03T06:00:00.000Z',
    contributions: { ...data.contributions, commits: 1234, pullRequests: 7, issues: 0 },
    totals: { stars: 1, publicRepos: 23, forks: 2, followers: 5 },
    languages: [{ name: 'Python', bytes: 450 }, { name: 'Jupyter Notebook', bytes: 299 }, { name: 'HTML', bytes: 251 }],
    ...overrides,
  };
};
const render = (data) => renderCards(config, { definitions, data });
const textsOf = (svg) => [...svg.matchAll(/<text [^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);
const find = (outputs, name) => outputs.find((o) => o.file === `${name}-dark.svg`).svg;

test('tower heights are logarithmic, honest at zero and not inflated when small', () => {
  assert.equal(towerBlocks(0), 0);
  assert.equal(towerBlocks(1), 1);
  assert.ok(towerBlocks(5) <= 3, 'a handful stays short');
  assert.ok(towerBlocks(10) < towerBlocks(100) && towerBlocks(100) < towerBlocks(1000));
  assert.equal(towerBlocks(1000), 10);
  assert.equal(towerBlocks(50_000, 50_000), 10);
});

test('largest-remainder allocation always totals 100', () => {
  assert.deepEqual(allocate([1, 1, 1]), [34, 33, 33]);
  assert.deepEqual(allocate([450, 299, 251]), [45, 30, 25]);
  assert.deepEqual(allocate([]), []);
  assert.deepEqual(allocate([0, 0]), [0, 0]);
  for (let n = 1; n < 40; n++) {
    assert.equal(allocate(Array.from({ length: n }, (_, i) => (i * 7919 + 13) % 997 + 1)).reduce((a, b) => a + b), 100);
  }
});

test('small languages are grouped as Other', () => {
  const shares = languageShares(['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((name, i) => ({ name, bytes: 700 - i * 100 })));
  assert.deepEqual(shares.map((s) => s.name), ['A', 'B', 'C', 'D', 'E', 'Other']);
  assert.equal(shares.reduce((sum, s) => sum + s.squares, 0), 100);
  assert.deepEqual(languageShares([{ name: 'A', bytes: 1000 }, { name: 'B', bytes: 1 }, { name: 'C', bytes: 1 }])
    .map((s) => s.name), ['A', 'Other']);
  assert.deepEqual(languageShares([]), []);
  assert.deepEqual(languageShares([{ name: 'A', bytes: 0 }]), []);
});

test('streaks: zero days, ties, and a current day still in progress', () => {
  const run = (counts) => streaks(series('2026-03-01', counts));
  assert.equal(run([0, 0, 0]).longest.length, 0);
  assert.equal(run([0, 0, 0]).current.length, 0);
  assert.deepEqual([run([1, 1, 0, 1, 1]).longest.start, run([1, 1, 0, 1, 1]).longest.end], ['2026-03-04', '2026-03-05']);
  assert.equal(run([0, 1, 1, 1, 0]).current.length, 3, 'today without contributions does not break it');
  assert.equal(run([0, 1, 1, 0, 0]).current.length, 0, 'two empty days do');
  assert.equal(run([1, 0, 1]).current.length, 1);
  assert.equal(run([1, 1, 0]).current.openStart, true);
  assert.equal(run([0, 1, 1]).current.openStart, false);
  assert.match(streakRange(run([1, 1, 0]).current), /^on or before 1 Mar 2026/);
});

test('streaks run across leap days and year boundaries', () => {
  const leap = streaks(series('2028-02-27', [1, 1, 1, 1]));
  assert.deepEqual([leap.longest.length, leap.longest.end], [4, '2028-03-01']);
  const year = streaks(series('2025-12-30', [1, 1, 1, 1]));
  assert.deepEqual([year.longest.start, year.longest.end], ['2025-12-30', '2026-01-02']);
});

test('calendar matches GitHub week alignment', () => {
  assert.equal(weekday('2026-12-13'), 0, 'a Sunday');
  assert.equal(weekday('2026-12-16'), 3, 'a Wednesday');
  const { cells, columns, months } = calendarLayout(series('2025-12-17', Array(365).fill(0)));
  assert.deepEqual([cells[0].column, cells[0].row], [0, 3]);
  assert.deepEqual([cells[4].column, cells[4].row], [1, 0], 'Sunday starts a new column');
  assert.equal(columns, 53);
  assert.ok(cells.every((c) => c.row === weekday(c.date)));
  assert.ok(months.every((m, i) => i === 0 || m.column - months[i - 1].column >= 3));
});

test('cards show exactly the fetched numbers', async () => {
  const data = realData();
  const outputs = await render(data);
  const stats = textsOf(find(outputs, 'stats'));
  for (const value of ['1,234', '7', '0', '1', '23', 'last 12 months', 'current total', 'as of 3 Jan 2026']) {
    assert.ok(stats.includes(value), value);
  }
  const languagesText = textsOf(find(outputs, 'languages'));
  for (const value of ['Python', '45.0%', 'Jupyter Notebook', '29.9%', 'HTML', '25.1%']) {
    assert.ok(languagesText.includes(value), value);
  }
  const streak = textsOf(find(outputs, 'streak'));
  assert.ok(streak.includes(data.contributions.total.toLocaleString('en-US')));
  assert.ok(streak.includes(`${streaks(data.contributions.days).longest.length} days`));
});

test('a zero value draws no blocks', async () => {
  const data = realData();
  data.contributions = { ...data.contributions, commits: 0, pullRequests: 0, issues: 0 };
  data.totals = { ...data.totals, stars: 0, publicRepos: 0 };
  const svg = find(await render(data), 'stats');
  assert.doesNotMatch(svg, /width="62" height="18"/);
  assert.equal(textsOf(svg).filter((t) => t === '0').length, 5);
});

test('the grid holds exactly 100 language squares', async () => {
  const svg = find(await render(realData()), 'languages');
  const squares = svg.match(/<rect [^>]*width="29"[^>]*>/g);
  assert.equal(squares.filter((s) => s.includes('class=')).length, 100);
});

test('sample data is always labelled and real data never is', async () => {
  for (const { file, svg } of await render(sampleDataset())) {
    assert.ok(textsOf(svg).includes(SAMPLE_LABEL), file);
    assert.match(svg, /<title id="[^"]+">Sample data:/, file);
  }
  for (const { svg } of await render(realData())) assert.ok(!svg.includes(SAMPLE_LABEL));
});

test('empty language data and an empty calendar still render', async () => {
  const data = realData({ languages: [] });
  data.contributions = { ...data.contributions, total: 0, days: data.contributions.days.map(([d]) => [d, 0, 0]) };
  const outputs = await render(data);
  assert.ok(textsOf(find(outputs, 'languages')).includes('No language data yet'));
  assert.ok(textsOf(find(outputs, 'streak')).includes('no active days'));
  for (const { file, svg } of outputs) assert.deepEqual(await validateSvg(svg), [], file);
});

test('statistics cards are valid, deterministic, offline and calm under reduced motion', async (t) => {
  const data = realData();
  const first = await render(data);
  const refuse = () => { throw new Error('network access attempted'); };
  t.mock.method(globalThis, 'fetch', refuse);
  t.mock.method(net.Socket.prototype, 'connect', refuse);
  assert.deepEqual(await render(data), first);
  for (const { file, svg } of first) {
    assert.deepEqual(await validateSvg(svg), [], file);
    assert.doesNotMatch(forceReducedMotion(svg), /prefers-reduced-motion/);
  }
  for (const card of definitions) {
    const { timeline } = card.draw({ theme: themes.light, config, data });
    assert.ok(timeline.finishedShare >= 0.75 && timeline.finishedShare <= 0.8, card.name);
  }
});

test('series colours are distinct in both themes', () => {
  for (const theme of Object.values(themes)) assert.equal(new Set(theme.series).size, 6, theme.name);
});
