// Placeholder data used only until a real fetch succeeds. Cards drawn from it carry a
// "Sample data" label. It is fixed and seeded, so it never changes and is never saved.
import { seededRandom, weightedIndex } from '../random.mjs';

const DAY = 86_400_000;
const END = Date.parse('2026-01-03T00:00:00Z');
const LENGTH = 371;

export function sampleDataset() {
  const random = seededRandom('sample-calendar');
  const days = Array.from({ length: LENGTH }, (_, i) => {
    const date = new Date(END - (LENGTH - 1 - i) * DAY).toISOString().slice(0, 10);
    let level = weightedIndex(random, [50, 22, 14, 9, 5]);
    if (i >= 200 && i < 212) level = Math.max(1, level); // a visible example streak
    return [date, level * 2, level];
  });
  const total = days.reduce((sum, day) => sum + day[1], 0);
  return {
    sample: true,
    schema: 1,
    source: 'sample',
    username: 'sample',
    fetchedAt: new Date(END).toISOString(),
    contributions: { commits: 250, pullRequests: 20, issues: 8, restricted: 0, total, days },
    totals: { stars: 3, publicRepos: 12, forks: 0, followers: 4 },
    languages: [
      { name: 'Language A', bytes: 420 }, { name: 'Language B', bytes: 260 },
      { name: 'Language C', bytes: 150 }, { name: 'Language D', bytes: 90 },
      { name: 'Language E', bytes: 50 }, { name: 'Language F', bytes: 20 },
      { name: 'Language G', bytes: 10 },
    ],
  };
}
