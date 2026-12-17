// Grammar, data safeguards, publishing and the workflow. Nothing contacts GitHub.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { statsCard } from '../src/cards/stats.mjs';
import { streakCard } from '../src/cards/streak.mjs';
import { loadConfig } from '../src/config.mjs';
import { readDataset, sameData, saveDataset } from '../src/github/dataset.mjs';
import { sampleDataset } from '../src/github/sample.mjs';
import { countOf } from '../src/metrics.mjs';
import { DATA_PATH } from '../src/paths.mjs';
import { generatedFiles, MESSAGE, publish } from '../src/publish.mjs';
import { themes } from '../src/theme.mjs';

const config = await loadConfig();
const at = (path) => fileURLToPath(new URL(path, import.meta.url));

test('counts are singular only for exactly one', () => {
  assert.equal(countOf(0, 'star'), '0 stars');
  assert.equal(countOf(1, 'star'), '1 star');
  assert.equal(countOf(1234, 'star'), '1,234 stars');
  assert.equal(countOf(1, 'public repository', 'public repositories'), '1 public repository');
});

const withCounts = (n) => {
  const data = sampleDataset();
  data.contributions = {
    ...data.contributions, commits: n, pullRequests: n, issues: n, total: n,
    days: data.contributions.days.map(([date], i, all) => [date, i === all.length - 1 ? n : 0, i === all.length - 1 && n ? 1 : 0]),
  };
  data.totals = { ...data.totals, stars: n, publicRepos: n };
  return data;
};

test('statistics and streak text agree with the numbers', async () => {
  const one = withCounts(1);
  assert.match(statsCard.alt(config, one), /1 commit, 1 pull request, 1 issue\. Now: 1 star, 1 public repository\./);
  assert.match(streakCard.alt(config, one), /: 1 contribution\. Current streak 1 day\. Longest streak 1 day,/);
  const two = withCounts(2);
  assert.match(statsCard.alt(config, two), /2 commits, 2 pull requests, 2 issues\. Now: 2 stars, 2 public repositories\./);
  const svg = await streakCard.draw({ theme: themes.dark, config, data: one }).render();
  assert.match(svg, />contribution<\/text>/);
});

test('a same-day refetch with identical figures changes nothing', async () => {
  const stored = await readDataset();
  const later = { ...stored, fetchedAt: stored.fetchedAt.replace(/T.*/, 'T23:59:59.000Z') };
  assert.ok(sameData(stored, later));
  assert.ok(!sameData(stored, { ...stored, fetchedAt: '2000-01-01T00:00:00.000Z' }));
  assert.ok(!sameData(stored, { ...later, totals: { ...stored.totals, stars: stored.totals.stars + 1 } }));
});

/** A stored result with activity on one day, and a later result reporting none at all. */
function activeThenZero(activeIndex) {
  const stored = sampleDataset();
  delete stored.sample;
  stored.contributions.total = 5;
  stored.contributions.days = stored.contributions.days
    .map(([date], i) => [date, i === activeIndex ? 5 : 0, i === activeIndex ? 1 : 0]);
  const zero = structuredClone(stored);
  zero.contributions.total = 0;
  zero.contributions.days = zero.contributions.days.map(([date]) => [date, 0, 0]);
  return { stored, zero };
}

async function scratchPath(t) {
  const dir = await mkdtemp(join(tmpdir(), 'zero-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return join(dir, 'github.json');
}

const after = (data, days) => new Date(Date.parse(data.fetchedAt) + days * 86_400_000).toISOString();

test('a sudden drop to no contributions is distrusted for a week, then accepted', async (t) => {
  const path = await scratchPath(t);
  const { stored, zero } = activeThenZero(200);
  await saveDataset(stored, path);
  await assert.rejects(saveDataset({ ...zero, fetchedAt: after(stored, 6) }, path), /no contributions/);
  await saveDataset({ ...zero, fetchedAt: after(stored, 7) }, path);
  assert.equal((await readDataset(path)).contributions.total, 0);
});

test('no contributions is accepted once the earlier activity has left the calendar', async (t) => {
  const path = await scratchPath(t);
  const { stored, zero } = activeThenZero(0);
  await saveDataset(stored, path);
  zero.contributions.days = zero.contributions.days.map(([date, count, level]) =>
    [new Date(Date.parse(date) + 86_400_000).toISOString().slice(0, 10), count, level]);
  await saveDataset({ ...zero, fetchedAt: after(stored, 1) }, path);
  assert.equal((await readDataset(path)).contributions.total, 0);
});

test('fetch --require-token fails loudly and keeps the data', async () => {
  const before = await readFile(DATA_PATH, 'utf8');
  const run = spawnSync(process.execPath, [at('../fetch.mjs'), '--require-token'],
    { env: { ...process.env, GITHUB_TOKEN: '', GITHUB_ACTIONS: 'true' }, encoding: 'utf8' });
  assert.equal(run.status, 1);
  assert.match(run.stderr, /^::error::GITHUB_TOKEN is not set/);
  assert.equal(await readFile(DATA_PATH, 'utf8'), before);
});

/** A repository with its own bare remote, holding one version of every generated file. */
async function repository(t) {
  const base = await mkdtemp(join(tmpdir(), 'publish-'));
  t.after(() => rm(base, { recursive: true, force: true }));
  const root = join(base, 'work');
  const remote = join(base, 'remote.git');
  const git = (cwd, ...args) => {
    const run = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com',
      '-c', 'commit.gpgsign=false', '-c', 'core.autocrlf=false', ...args], { cwd, encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr);
    return run.stdout.trim();
  };
  const put = async (file, text) => {
    await mkdir(dirname(join(root, file)), { recursive: true });
    await writeFile(join(root, file), text);
  };
  await mkdir(root);
  git(base, 'init', '--quiet', '--bare', '-b', 'main', remote);
  git(root, 'init', '--quiet', '-b', 'main');
  git(root, 'config', 'core.autocrlf', 'false');
  for (const file of [...generatedFiles(config), 'source.mjs']) await put(file, 'one\n');
  git(root, 'add', '-A');
  git(root, 'commit', '--quiet', '-m', 'start');
  git(root, 'remote', 'add', 'origin', remote);
  git(root, 'push', '--quiet', 'origin', 'main');
  return { base, root, remote, git, put, head: () => git(remote, 'rev-parse', 'main') };
}

test('publishing commits only changed generated files, as the bot', async (t) => {
  const repo = await repository(t);
  await repo.put('README.md', 'two\n');
  await repo.put('profile/cards/stats-dark.svg', 'two\n');
  await repo.put('stray.log', 'untracked\n');
  const result = publish({ root: repo.root, branch: 'main', config });
  assert.deepEqual(result.files.sort(), ['README.md', 'profile/cards/stats-dark.svg']);
  assert.equal(repo.git(repo.remote, 'log', '-1', '--format=%s|%an', 'main'), `${MESSAGE}|github-actions[bot]`);
});

test('publishing without changes makes no commit', async (t) => {
  const repo = await repository(t);
  const before = repo.head();
  assert.equal(publish({ root: repo.root, branch: 'main', config }).committed, false);
  assert.equal(repo.head(), before);
});

test('a changed source file stops publishing', async (t) => {
  const repo = await repository(t);
  const before = repo.head();
  await repo.put('README.md', 'two\n');
  await repo.put('source.mjs', 'two\n');
  assert.throws(() => publish({ root: repo.root, branch: 'main', config }), /outside the generated list.*source\.mjs/);
  assert.equal(repo.head(), before);
});

test('a remote that moved is never overwritten', async (t) => {
  const repo = await repository(t);
  const other = join(repo.base, 'other');
  repo.git(repo.base, 'clone', '--quiet', repo.remote, other);
  await writeFile(join(other, 'source.mjs'), 'theirs\n');
  repo.git(other, 'commit', '--quiet', '-am', 'theirs');
  repo.git(other, 'push', '--quiet', 'origin', 'main');
  const before = repo.head();
  await repo.put('README.md', 'two\n');
  assert.throws(() => publish({ root: repo.root, branch: 'main', config }), /nothing was forced/);
  assert.equal(repo.head(), before);
});

test('publish.mjs refuses to run outside GitHub Actions', () => {
  const run = spawnSync(process.execPath, [at('../publish.mjs')],
    { env: { ...process.env, GITHUB_ACTIONS: '' }, encoding: 'utf8' });
  assert.equal(run.status, 1);
});

test('the workflow keeps its safeguards', async () => {
  const yaml = (await readFile(at('../../.github/workflows/profile-cards.yml'), 'utf8')).replace(/\r\n/g, '\n');
  assert.match(yaml, /cron: '0 0 \* \* \*'/);
  assert.match(yaml, /workflow_dispatch:/);
  assert.match(yaml, /^permissions: \{\}$/m);
  assert.match(yaml, /cancel-in-progress: false/);
  assert.match(yaml, /persist-credentials: false/);
  // The only secret ever allowed is the documented read-only fallback token.
  assert.doesNotMatch(yaml, /--force|secrets\.(?!PROFILE_TOKEN\b)/);
  for (const [, ref] of yaml.matchAll(/uses: \S+@(\S+)/g)) assert.match(ref, /^[0-9a-f]{40}$/);
  const order = ['npm ci --ignore-scripts', 'fetch.mjs --require-token', 'validate.mjs --data', 'npm run render',
    'npm run validate', 'npm test', 'publish.mjs'].map((step) => yaml.indexOf(step));
  assert.ok(order.every((position, i) => position > (order[i - 1] ?? 0)), `step order: ${order}`);

  const paths = [...yaml.slice(yaml.indexOf('paths:'), yaml.indexOf('\npermissions:')).matchAll(/- '([^']+)'/g)].map((m) => m[1]);
  const covers = (pattern, file) => new RegExp(`^${pattern.replaceAll('.', '\\.').replaceAll('**', '\u0000')
    .replaceAll('*', '[^/]*').replaceAll('\u0000', '.*')}$`).test(file);
  for (const file of generatedFiles(config)) assert.ok(!paths.some((p) => covers(p, file)), `${file} would retrigger`);
  for (const file of ['profile/config.json', 'profile/src/cards/stats.mjs', 'profile/render.mjs']) {
    assert.ok(paths.some((p) => covers(p, file)), file);
  }
  assert.ok(existsSync(at('../../package-lock.json')));
});
