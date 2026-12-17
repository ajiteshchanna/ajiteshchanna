// Validation and safe storage of the fetched data.
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { DATA_PATH } from '../paths.mjs';
import { sampleDataset } from './sample.mjs';

export const SCHEMA_VERSION = 1;

export const DEFINITIONS = Object.freeze({
  commits: 'Commit contributions to public repositories in the contribution window',
  pullRequests: 'Pull requests opened in the contribution window',
  issues: 'Issues opened in the contribution window',
  restricted: 'Contributions GitHub reports without details (private); 0 unless the profile shares them',
  total: 'All contributions in the calendar, as GitHub counts them',
  days: 'GitHub contribution calendar: [date, count, level 0-4], in GitHub\'s own day boundaries',
  stars: 'Current stars on public, owned, non-fork repositories',
  publicRepos: 'Current public repositories owned by the user, forks included',
  followers: 'Current followers',
  languages: 'Language bytes summed over public, owned, non-fork repositories (archived included)',
});

const DAY = 86_400_000;
/** How long an unexplained drop to zero contributions is distrusted. */
const ZERO_GRACE = 7 * DAY;
const isCount = (value) => Number.isSafeInteger(value) && value >= 0;
export const dayNumber = (date) => Date.parse(`${date}T00:00:00Z`) / DAY;

export function validateDataset(data, { username } = {}) {
  const problems = [];
  const need = (ok, message) => { if (!ok) problems.push(message); };

  need(data?.schema === SCHEMA_VERSION, 'unknown schema');
  need(!username || data?.username?.toLowerCase() === username.toLowerCase(), 'data belongs to another user');
  need(!Number.isNaN(Date.parse(data?.fetchedAt)), 'fetchedAt is not a date');

  const c = data?.contributions;
  for (const key of ['commits', 'pullRequests', 'issues', 'restricted', 'total']) {
    need(isCount(c?.[key]), `contributions.${key} must be a whole number`);
  }
  for (const key of ['stars', 'publicRepos', 'forks', 'followers']) {
    need(isCount(data?.totals?.[key]), `totals.${key} must be a whole number`);
  }

  const days = c?.days;
  need(Array.isArray(days) && days.length >= 364 && days.length <= 378, 'calendar must cover about one year');
  if (Array.isArray(days)) {
    let previous;
    let sum = 0;
    for (const day of days) {
      const [date, count, level] = day;
      const number = dayNumber(date);
      if (!Number.isInteger(number) || new Date(number * DAY).toISOString().slice(0, 10) !== date
        || !isCount(count) || !Number.isInteger(level) || level < 0 || level > 4
        || (count === 0) !== (level === 0)) {
        problems.push(`bad calendar day: ${JSON.stringify(day)}`);
        break;
      }
      if (previous !== undefined && number !== previous + 1) {
        problems.push(`calendar days are not consecutive at ${date}`);
        break;
      }
      previous = number;
      sum += count;
    }
    need(problems.length > 0 || sum === c.total, 'calendar days do not add up to the total');
  }

  need(Array.isArray(data?.languages)
    && data.languages.every((l) => typeof l.name === 'string' && l.name && isCount(l.bytes)),
  'languages must list names and byte counts');
  return problems;
}

/** Returns the stored data, or null if none has been fetched yet. */
export async function readDataset(path = DATA_PATH, options = {}) {
  let text;
  try {
    text = await readFile(path, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
  const data = JSON.parse(text);
  const problems = validateDataset(data, options);
  if (problems.length) throw new Error(`Stored GitHub data is invalid: ${problems.join('; ')}`);
  return data;
}

/** Data for drawing: the last good fetch, otherwise clearly flagged sample data. */
export async function loadData(path = DATA_PATH, options = {}) {
  return await readDataset(path, options) ?? sampleDataset();
}

/** True when two fetches on the same day would draw exactly the same cards. */
export function sameData(previous, next) {
  const comparable = (data) => JSON.stringify({ ...data, fetchedAt: String(data.fetchedAt).slice(0, 10) });
  return comparable(previous) === comparable(next);
}

/** Writes through a temporary file, so a failure can never leave half a dataset. */
export async function saveDataset(data, path = DATA_PATH, options = {}) {
  if (data?.sample) throw new Error('Sample data is never saved');
  const problems = validateDataset(data, options);
  const previous = await readDataset(path).catch(() => null);
  if (previous && previous.totals.publicRepos > 0 && data?.totals?.publicRepos === 0) {
    problems.push('the new result has no repositories although the previous one did');
  }
  // Zero is believed once the earlier activity has left the calendar, or after a week of
  // zero results, so a quiet account is never rejected for good.
  if (previous && previous.contributions.total > 0 && data?.contributions?.total === 0) {
    const start = data.contributions.days?.[0]?.[0];
    const expected = previous.contributions.days.some(([date, count]) => count > 0 && date >= start);
    if (expected && Date.parse(data.fetchedAt) - Date.parse(previous.fetchedAt) < ZERO_GRACE) {
      problems.push('the new result has no contributions although the previous one did');
    }
  }
  if (problems.length) throw new Error(`Refusing to save: ${problems.join('; ')}`);

  await mkdir(dirname(path), { recursive: true });
  const temporary = `${path}.${process.pid}.tmp`;
  try {
    await writeFile(temporary, `${JSON.stringify(data)}\n`);
    await rename(temporary, path);
  } finally {
    await rm(temporary, { force: true });
  }
}
