import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fixtures, productionCards } from './cards/index.mjs';
import { loadConfig } from './config.mjs';
import { loadData } from './github/dataset.mjs';
import { CARDS_DIR } from './paths.mjs';
import { loadPortrait } from './portrait.mjs';
import { themeNames, themesFor } from './theme.mjs';
import { validateSvg } from './validate-svg.mjs';

/** Draws every card in every theme without touching the network or the original photo. */
export async function renderCards(config, { portrait, data, definitions = [...productionCards(config), ...fixtures] } = {}) {
  const grid = portrait ?? await loadPortrait();
  const stats = data ?? await loadData(undefined, { username: config.identity.username });
  const outputs = [];
  for (const definition of definitions) {
    for (const themeName of themeNames) {
      const svg = await definition.draw({ theme: themesFor(config.palette)[themeName], config, portrait: grid, data: stats }).render();
      outputs.push({ file: `${definition.name}-${themeName}.svg`, svg });
    }
  }
  return outputs;
}

/** Renders, validates everything, and only then writes. */
export async function writeCards({ outDir = CARDS_DIR, config } = {}) {
  const outputs = await renderCards(config ?? await loadConfig());
  for (const { file, svg } of outputs) {
    const problems = await validateSvg(svg);
    if (problems.length) throw new Error(`${file}: ${problems.join('; ')}`);
  }
  await mkdir(outDir, { recursive: true });
  for (const { file, svg } of outputs) await writeFile(join(outDir, file), svg);
  return outputs.map(({ file, svg }) => ({ file, bytes: Buffer.byteLength(svg) }));
}
