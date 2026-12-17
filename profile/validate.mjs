import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { loadConfig } from './src/config.mjs';
import { readDataset } from './src/github/dataset.mjs';
import { CARDS_DIR } from './src/paths.mjs';
import { checkReadme } from './src/readme.mjs';
import { validateSvg } from './src/validate-svg.mjs';

const config = await loadConfig();
// The published cards must come from a real, valid fetch: sample data is a failure here.
const stored = await readDataset(undefined, { username: config.identity.username });
console.log(`${stored ? 'ok  ' : 'FAIL'} data/github.json${stored ? '' : ' is missing'}`);
if (!stored) process.exit(1);
if (process.argv.includes('--data')) process.exit(0);

const files = (await readdir(CARDS_DIR)).filter((file) => file.endsWith('.svg'));
if (files.length === 0) throw new Error('No cards found. Run "npm run render" first.');
for (const file of files) {
  const problems = await validateSvg(await readFile(join(CARDS_DIR, file), 'utf8'));
  console.log(`${problems.length ? 'FAIL' : 'ok  '} ${file} ${problems.join('; ')}`);
  if (problems.length) process.exitCode = 1;
}

const stale = await checkReadme();
console.log(`${stale.length ? 'FAIL' : 'ok  '} README.md ${stale.join('; ')}`);
if (stale.length) process.exitCode = 1;
