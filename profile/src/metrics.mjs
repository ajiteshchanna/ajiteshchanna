// Pure calculations behind the statistics cards.
import { dayNumber } from './github/dataset.mjs';

export const TOWER_BLOCKS = 10;
/** A full tower always means at least this many, so small totals stay small. */
export const TOWER_CEILING = 1000;
export const LANGUAGE_SQUARES = 100;
const NAMED_LANGUAGES = 5;

/** Logarithmic tower height. Zero has no blocks; anything above zero has at least one. */
export function towerBlocks(value, maxValue = 0) {
  if (value <= 0) return 0;
  const ceiling = Math.max(TOWER_CEILING, maxValue);
  return Math.max(1, Math.round((TOWER_BLOCKS * Math.log1p(value)) / Math.log1p(ceiling)));
}

/** Largest-remainder rounding: whole numbers that add up to exactly `total`. */
export function allocate(values, total = LANGUAGE_SQUARES) {
  const sum = values.reduce((a, b) => a + b, 0);
  if (sum <= 0) return values.map(() => 0);
  const exact = values.map((v) => (v * total) / sum);
  const result = exact.map(Math.floor);
  const order = exact.map((v, i) => i)
    .sort((a, b) => (exact[b] - result[b]) - (exact[a] - result[a]) || a - b);
  const missing = total - result.reduce((a, b) => a + b, 0);
  for (let i = 0; i < missing; i++) result[order[i]]++;
  return result;
}

/** Up to five languages of at least 1%, the rest grouped as "Other". */
export function languageShares(languages) {
  const sorted = languages.filter((l) => l.bytes > 0)
    .sort((a, b) => b.bytes - a.bytes || (a.name < b.name ? -1 : 1));
  const total = sorted.reduce((sum, l) => sum + l.bytes, 0);
  if (total === 0) return [];

  const named = sorted.filter((l) => l.bytes / total >= 0.01).slice(0, NAMED_LANGUAGES);
  let rest = sorted.filter((l) => !named.includes(l));
  if (rest.length === 1) { named.push(rest[0]); rest = []; }
  const entries = named.map((l) => ({ ...l }));
  if (rest.length) entries.push({ name: 'Other', bytes: rest.reduce((sum, l) => sum + l.bytes, 0), other: true });

  const squares = allocate(entries.map((e) => e.bytes));
  return entries.map((e, i) => ({ ...e, share: e.bytes / total, squares: squares[i] }));
}

/**
 * Streaks over GitHub's calendar days, which must be consecutive and end on the day
 * of the fetch. That last day may still be in progress, so having no contributions on
 * it does not end the current streak.
 */
export function streaks(days) {
  let longest = { length: 0, start: null, end: null };
  let run = { length: 0, start: null };
  for (const [date, count] of days) {
    if (count === 0) {
      run = { length: 0, start: null };
      continue;
    }
    run = { length: run.length + 1, start: run.start ?? date };
    // ">=" so that of two equal streaks the more recent one is shown.
    if (run.length >= longest.length) longest = { length: run.length, start: run.start, end: date };
  }

  let index = days.length - 1;
  if (index >= 0 && days[index][1] === 0) index--;
  let current = { length: 0, start: null, end: null };
  if (index >= 0 && days[index][1] > 0) {
    const end = days[index][0];
    let start = index;
    while (start > 0 && days[start - 1][1] > 0) start--;
    current = { length: index - start + 1, start: days[start][0], end };
  }
  // A streak touching the first day may have begun before the calendar does.
  const openStart = (streak) => streak.length > 0 && streak.start === days[0][0];
  return {
    current: { ...current, openStart: openStart(current) },
    longest: { ...longest, openStart: openStart(longest) },
  };
}

/** Weekday with Sunday as 0, as in GitHub's calendar. */
export const weekday = (date) => (((dayNumber(date) + 4) % 7) + 7) % 7;

/** Places each day in a week column and weekday row, and labels where months begin. */
export function calendarLayout(days) {
  const offset = days.length ? weekday(days[0][0]) : 0;
  const cells = days.map(([date, count, level], i) => ({
    date, count, level, column: Math.floor((i + offset) / 7), row: (i + offset) % 7,
  }));
  const columns = cells.length ? cells.at(-1).column + 1 : 0;

  const starts = [];
  let previous;
  for (const cell of cells) {
    if (cells.indexOf(cell) !== 0 && cell.row !== 0) continue;
    const month = Number(cell.date.slice(5, 7)) - 1;
    if (month !== previous) starts.push({ column: cell.column, month });
    previous = month;
  }
  // Drop a label that would collide with the next one.
  const months = starts.filter((s, i) => (starts[i + 1]?.column ?? columns + 2) - s.column >= 3);
  return { cells, columns, months };
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const monthName = (index) => MONTHS[index];
export const formatDate = (date) => {
  const [year, month, day] = date.slice(0, 10).split('-').map(Number);
  return `${day} ${MONTHS[month - 1]} ${year}`;
};
export const formatCount = (value) => value.toLocaleString('en-US');
/** "1 star", "0 stars", "1,234 stars". */
export const plural = (value, one, many = `${one}s`) => (value === 1 ? one : many);
export const countOf = (value, one, many) => `${formatCount(value)} ${plural(value, one, many)}`;
