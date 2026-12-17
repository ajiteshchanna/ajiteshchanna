// Commits and pushes regenerated files, and nothing else. Never forces.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { productionCards } from './cards/index.mjs';
import { themeNames } from './theme.mjs';

const AUTHOR = ['-c', 'user.name=github-actions[bot]',
  '-c', 'user.email=41898282+github-actions[bot]@users.noreply.github.com',
  '-c', 'commit.gpgsign=false'];
export const MESSAGE = 'chore: update profile cards';

/** The only paths an automatic commit may contain. */
export const generatedFiles = (config) => [
  'README.md',
  'profile/data/github.json',
  ...productionCards(config).flatMap(({ name }) => themeNames.map((theme) => `profile/cards/${name}-${theme}.svg`)),
];

/** Lets git push with the workflow token without storing it or putting it in arguments. */
const authEnvironment = (token) => (token ? {
  GIT_CONFIG_COUNT: '1',
  GIT_CONFIG_KEY_0: 'http.https://github.com/.extraheader',
  GIT_CONFIG_VALUE_0: `AUTHORIZATION: basic ${Buffer.from(`x-access-token:${token}`).toString('base64')}`,
} : {});

export function publish({ root, branch, config, token }) {
  const env = { ...process.env, GIT_TERMINAL_PROMPT: '0', ...authEnvironment(token) };
  const git = (args, { allow = [0] } = {}) => {
    const run = spawnSync('git', args, { cwd: root, env, encoding: 'utf8' });
    if (!allow.includes(run.status)) {
      const detail = (run.stderr || run.error?.message || '').trim();
      throw new Error(`git ${args.find((a) => !a.startsWith('-') && !a.includes('='))} failed: ${
        token ? detail.replaceAll(token, '[redacted]') : detail}`);
    }
    return run;
  };
  const lines = (args) => git(args).stdout.split('\n').map((line) => line.trim()).filter(Boolean);

  const allowed = generatedFiles(config);
  const unexpected = lines(['diff', '--name-only', '--no-renames', 'HEAD']).filter((file) => !allowed.includes(file));
  if (unexpected.length) {
    throw new Error(`Refusing to commit: files outside the generated list changed: ${unexpected.join(', ')}`);
  }

  git(['add', '--', ...allowed.filter((file) => existsSync(join(root, file)))]);
  const staged = lines(['diff', '--cached', '--name-only']);
  if (staged.length === 0) return { committed: false, files: [] };

  git([...AUTHOR, 'commit', '--quiet', '-m', MESSAGE]);
  try {
    git(['push', 'origin', `HEAD:refs/heads/${branch}`]);
  } catch (error) {
    throw new Error(`Push was not accepted, nothing was forced. If ${branch} moved during this run, `
      + `run the workflow again. ${error.message}`);
  }
  return { committed: true, files: staged };
}
