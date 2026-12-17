// All API traffic here is mocked. Nothing contacts GitHub.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { createClient, FetchError } from '../src/github/client.mjs';
import { collect } from '../src/github/collect.mjs';
import { loadData, readDataset, saveDataset, validateDataset } from '../src/github/dataset.mjs';
import { sampleDataset } from '../src/github/sample.mjs';
import { DATA_PATH } from '../src/paths.mjs';

const TOKEN = 'test-token-do-not-print';
const DAY = 86_400_000;

const calendarDays = (length = 366, end = '2026-12-16') => Array.from({ length }, (_, i) => {
  const date = new Date(Date.parse(end) - (length - 1 - i) * DAY).toISOString().slice(0, 10);
  const count = i % 5 === 0 ? 3 : 0;
  return { date, contributionCount: count, contributionLevel: count ? 'FIRST_QUARTILE' : 'NONE' };
});
const languages = (entries, next = null) => ({
  pageInfo: { hasNextPage: Boolean(next), endCursor: next },
  edges: entries.map(([name, size]) => ({ size, node: { name } })),
});
const repo = (name, extra = {}) => ({
  name, isFork: false, isPrivate: false, stargazerCount: 0, languages: languages([['Python', 100]]), ...extra,
});

/** A fake GraphQL endpoint with two repository pages and a second language page. */
function fakeGraphql({ days = calendarDays(), mutate = (x) => x } = {}) {
  const calls = [];
  const first = [repo('a', { stargazerCount: 2, languages: languages([['Python', 100]], 'L1') }), repo('b', { isFork: true, stargazerCount: 50 })];
  const second = [repo('c', { stargazerCount: 1, languages: languages([['HTML', 40], ['Python', 10]]) })];
  const graphql = async (query, variables) => {
    const kind = /query (\w+)/.exec(query)[1];
    calls.push([kind, variables.after ?? null]);
    if (kind === 'Profile') {
      return mutate({
        user: {
          followers: { totalCount: 7 },
          contributionsCollection: {
            totalCommitContributions: 120,
            totalPullRequestContributions: 4,
            totalIssueContributions: 0,
            restrictedContributionsCount: 0,
            contributionCalendar: {
              totalContributions: days.reduce((sum, d) => sum + d.contributionCount, 0),
              weeks: [{ contributionDays: days }],
            },
          },
        },
      }, kind);
    }
    if (kind === 'Languages') return mutate({ repository: { languages: languages([['Jupyter Notebook', 500]]) } }, kind);
    return mutate({
      user: {
        repositories: {
          totalCount: 3,
          pageInfo: variables.after ? { hasNextPage: false, endCursor: null } : { hasNextPage: true, endCursor: 'R1' },
          nodes: variables.after ? second : first,
        },
      },
    }, kind);
  };
  return { graphql, calls };
}
const collectFake = (options) => collect(fakeGraphql(options).graphql, { username: 'octo', now: new Date('2026-12-16T10:00:00Z') });

const response = (status, body, headers = {}) => new Response(
  typeof body === 'string' ? body : JSON.stringify(body), { status, headers });
/** Client whose fetch returns the given responses in turn. */
function scripted(...replies) {
  const state = { calls: 0, waits: [] };
  state.client = createClient({
    token: TOKEN,
    sleep: async (ms) => { state.waits.push(ms); },
    fetchImpl: async () => {
      const reply = replies[Math.min(state.calls++, replies.length - 1)];
      if (reply instanceof Error) throw reply;
      return reply.clone();
    },
  });
  return state;
}
const failsAs = (kind) => (error) => {
  assert.ok(error instanceof FetchError, String(error));
  assert.equal(error.kind, kind);
  assert.ok(!error.message.includes(TOKEN));
  return true;
};

test('collects every page and aggregates only owned, non-fork repositories', async () => {
  const { graphql, calls } = fakeGraphql();
  const data = await collect(graphql, { username: 'octo', now: new Date('2026-12-16T10:00:00Z') });
  assert.deepEqual(calls, [['Profile', null], ['Repositories', null], ['Repositories', 'R1'], ['Languages', 'L1']]);
  assert.deepEqual(data.totals, { stars: 3, publicRepos: 3, forks: 1, followers: 7 });
  assert.deepEqual(data.languages, [
    { name: 'Jupyter Notebook', bytes: 500 }, { name: 'Python', bytes: 110 }, { name: 'HTML', bytes: 40 },
  ]);
  assert.equal(data.contributions.commits, 120);
  assert.equal(data.contributions.days.length, 366);
  assert.deepEqual(validateDataset(data, { username: 'OCTO' }), []);
});

test('incomplete results are rejected', async () => {
  for (const mutate of [
    (body, kind) => { if (kind === 'Repositories') body.user.repositories.totalCount = 9; return body; },
    (body, kind) => { if (kind === 'Repositories') body.user.repositories.pageInfo = { hasNextPage: true, endCursor: null }; return body; },
    (body, kind) => (kind === 'Languages' ? { repository: null } : body),
  ]) {
    await assert.rejects(collectFake({ mutate }), failsAs('partial'));
  }
  await assert.rejects(collectFake({ mutate: (body, kind) => (kind === 'Profile' ? { user: null } : body) }), failsAs('invalid'));
});

test('a successful response is returned', async () => {
  const state = scripted(response(200, { data: { ok: 1 } }));
  assert.deepEqual(await state.client('query X { a }'), { ok: 1 });
});

test('a missing token is refused without any request', () => {
  assert.throws(() => createClient({ token: '' }), failsAs('auth'));
});

test('an invalid token is not retried', async () => {
  const state = scripted(response(401, { message: 'Bad credentials' }));
  await assert.rejects(state.client('q'), failsAs('auth'));
  assert.equal(state.calls, 1);
});

test('a token that can read private repositories is refused', async () => {
  const state = scripted(response(200, { data: { ok: 1 } }, { 'x-oauth-scopes': 'read:user, repo' }));
  await assert.rejects(state.client('q'), failsAs('scope'));
});

test('short rate limits are waited out, exhausted ones are not', async () => {
  const short = scripted(response(403, {}, { 'retry-after': '2' }), response(200, { data: { ok: 1 } }));
  assert.deepEqual(await short.client('q'), { ok: 1 });
  assert.deepEqual(short.waits, [2000]);
  for (const reply of [
    response(403, {}, { 'x-ratelimit-remaining': '0' }),
    response(429, {}, { 'retry-after': '3600' }),
    response(200, { errors: [{ type: 'RATE_LIMITED', message: 'limit' }] }),
  ]) {
    const state = scripted(reply);
    await assert.rejects(state.client('q'), failsAs('rate-limit'));
    assert.equal(state.calls, 1);
  }
});

test('network failures, timeouts and server errors are retried a bounded number of times', async () => {
  const timeout = Object.assign(new Error('timed out'), { name: 'TimeoutError' });
  for (const [reply, kind] of [[new Error(`socket ${TOKEN}`), 'network'], [timeout, 'network'], [response(502, 'bad gateway'), 'server']]) {
    const state = scripted(reply);
    await assert.rejects(state.client('q'), failsAs(kind));
    assert.equal(state.calls, 3);
    assert.deepEqual(state.waits, [1000, 2000]);
  }
  const recovers = scripted(new Error('reset'), response(200, { data: { ok: 1 } }));
  assert.deepEqual(await recovers.client('q'), { ok: 1 });
});

test('partial and unreadable responses are errors', async () => {
  const partial = scripted(response(200, { data: { user: {} }, errors: [{ message: `failed for ${TOKEN}` }] }));
  await assert.rejects(partial.client('q'), failsAs('partial'));
  await assert.rejects(scripted(response(200, 'not json')).client('q'), failsAs('partial'));
  await assert.rejects(scripted(response(200, {})).client('q'), failsAs('partial'));
});

test('validation catches inconsistent data', async () => {
  const good = await collectFake();
  const broken = [
    (d) => { d.contributions.total += 1; },
    (d) => { d.contributions.days.splice(10, 1); },
    (d) => { d.contributions.days.length = 30; },
    (d) => { d.contributions.days[1] = ['2025-13-40', 0, 0]; },
    (d) => { d.contributions.days[0][2] = 0; },
    (d) => { d.totals.stars = -1; },
    (d) => { d.languages = null; },
    (d) => { d.username = 'someone-else'; },
  ];
  for (const change of broken) {
    const data = structuredClone(good);
    change(data);
    assert.notDeepEqual(validateDataset(data, { username: 'octo' }), []);
  }
});

test('the last good dataset survives bad results and failed fetches', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'data-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, 'github.json');
  const good = await collectFake();
  await saveDataset(good, path);
  const before = await readFile(path, 'utf8');

  const empty = structuredClone(good);
  empty.totals.publicRepos = 0;
  const partial = structuredClone(good);
  partial.contributions.days = [];
  for (const bad of [empty, partial, sampleDataset(), {}]) {
    await assert.rejects(saveDataset(bad, path));
    assert.equal(await readFile(path, 'utf8'), before);
  }
  await assert.rejects(async () => saveDataset(await collect(scripted(response(502, '')).client, { username: 'octo' }), path));
  assert.equal(await readFile(path, 'utf8'), before);
  assert.deepEqual(await readdir(dir), ['github.json'], 'no temporary files are left');
});

test('without stored data the sample is used; a corrupt file is an error, not sample data', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'data-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, 'github.json');
  assert.equal(await readDataset(path), null);
  assert.equal((await loadData(path)).sample, true);
  assert.deepEqual(sampleDataset(), sampleDataset());
  assert.deepEqual(validateDataset(sampleDataset()), []);
  await writeFile(path, '{"schema":1}');
  await assert.rejects(loadData(path), /invalid/);
});

test('fetch.mjs without a token exits cleanly and writes nothing', () => {
  const had = existsSync(DATA_PATH);
  const env = { ...process.env, GITHUB_TOKEN: '' };
  const run = spawnSync(process.execPath, [fileURLToPath(new URL('../fetch.mjs', import.meta.url))], { env, encoding: 'utf8' });
  assert.equal(run.status, 0);
  assert.match(run.stdout, /GITHUB_TOKEN is not set/);
  assert.equal(existsSync(DATA_PATH), had);
});
