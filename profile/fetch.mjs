// Fetches public GitHub data into profile/data/github.json. Run explicitly; rendering
// never touches the network. The token is read from GITHUB_TOKEN and nowhere else.
// With --require-token (used in CI) a missing token is a failure, not a no-op.
import { createClient, redact } from './src/github/client.mjs';
import { collect } from './src/github/collect.mjs';
import { readDataset, sameData, saveDataset } from './src/github/dataset.mjs';
import { loadConfig } from './src/config.mjs';

const token = process.env.GITHUB_TOKEN?.trim();
/** In GitHub Actions the message is also shown on the run's summary page. */
const report = (message) => console.error(process.env.GITHUB_ACTIONS ? `::error::${message.replace(/\r?\n/g, ' ')}` : message);

if (!token && process.argv.includes('--require-token')) {
  report('GITHUB_TOKEN is not set: nothing fetched, previous data kept.');
  process.exitCode = 1;
} else if (!token) {
  console.log('GITHUB_TOKEN is not set: nothing fetched. Existing data, if any, is unchanged.');
} else {
  try {
    const { username } = (await loadConfig()).identity;
    const data = await collect(createClient({ token }), { username });
    const previous = await readDataset().catch(() => null);
    if (previous && sameData(previous, data)) {
      console.log('GitHub data has not changed today: stored data kept as it is.');
    } else {
      await saveDataset(data, undefined, { username });
      console.log(`Saved public data for ${username}: ${data.contributions.total} contributions, `
        + `${data.totals.publicRepos} repositories, ${data.languages.length} languages.`);
    }
  } catch (error) {
    report(`Fetch failed, previous data kept. [${error.kind ?? 'error'}] ${redact(error.message, token)}`);
    process.exitCode = 1;
  }
}
