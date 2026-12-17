// Used by the workflow only: commits and pushes changed generated files.
import { fileURLToPath } from 'node:url';
import { loadConfig } from './src/config.mjs';
import { publish } from './src/publish.mjs';

if (process.env.GITHUB_ACTIONS !== 'true') {
  console.error('publish.mjs commits and pushes, so it only runs inside GitHub Actions.');
  process.exit(1);
}

try {
  const { committed, files } = publish({
    root: fileURLToPath(new URL('..', import.meta.url)),
    branch: process.env.GITHUB_REF_NAME,
    config: await loadConfig(),
    token: process.env.GITHUB_TOKEN?.trim(),
  });
  console.log(committed ? `Pushed ${files.length} generated files:\n${files.join('\n')}` : 'No changes: nothing to commit.');
} catch (error) {
  console.error(`::error::${error.message.replace(/\r?\n/g, ' ')}`);
  process.exitCode = 1;
}
