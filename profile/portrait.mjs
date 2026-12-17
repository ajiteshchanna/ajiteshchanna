// Rebuilds profile/data/portrait.json from the local photo. Only needed when the photo
// or the portrait settings change; rendering uses the committed grid.
import { writeFile } from 'node:fs/promises';
import { loadConfig } from './src/config.mjs';
import { AVATAR_PATH, PORTRAIT_PATH } from './src/paths.mjs';
import { buildPortraitGrid } from './src/portrait.mjs';

const config = await loadConfig();
const grid = await buildPortraitGrid(AVATAR_PATH, config.portrait);
await writeFile(PORTRAIT_PATH, `${JSON.stringify(grid, null, 2)}\n`);
console.log('wrote profile/data/portrait.json');
