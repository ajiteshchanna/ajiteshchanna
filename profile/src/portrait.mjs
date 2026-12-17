// Turns a photo on a plain light background into a small grid of brightness levels.
// Purely deterministic image processing: crop, mask the background, average, quantise.

import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
import { PORTRAIT_PATH } from './paths.mjs';
import { PORTRAIT_SHADES } from './theme.mjs';

export const PORTRAIT_SIZE = 40;
export const EMPTY = '.';
const CELL_PIXELS = 10;

/** Marks background pixels: near-white and connected to the edge of the crop. */
function backgroundMask(pixels, side, threshold) {
  const mask = new Uint8Array(side * side);
  const queue = [];
  const visit = (x, y) => {
    if (x < 0 || y < 0 || x >= side || y >= side) return;
    const index = y * side + x;
    if (mask[index]) return;
    const o = index * 3;
    if (Math.min(pixels[o], pixels[o + 1], pixels[o + 2]) < threshold) return;
    mask[index] = 1;
    queue.push(index);
  };
  for (let i = 0; i < side; i++) {
    visit(i, 0); visit(i, side - 1); visit(0, i); visit(side - 1, i);
  }
  while (queue.length) {
    const index = queue.pop();
    const x = index % side;
    const y = (index - x) / side;
    visit(x + 1, y); visit(x - 1, y); visit(x, y + 1); visit(x, y - 1);
  }
  return mask;
}

const percentile = (sorted, share) => sorted[Math.round(share * (sorted.length - 1))];

/**
 * Settings:
 *  crop       square region of the source photo, in pixels
 *  threshold  channel value above which an edge-connected pixel counts as background
 *  sharpen    sigma of a mild sharpen that keeps thin details such as glasses
 *  detail     0..1, how far each cell leans towards its darkest pixels
 *  clip       share of cells allowed to saturate at each end of the tonal range
 *  gamma      midtone adjustment (below 1 brightens)
 *  equalize   0..1, blend towards an even spread of shades
 */
export async function buildPortraitGrid(input, settings) {
  const { crop, threshold, sharpen, detail, clip, gamma, equalize } = settings;
  const side = PORTRAIT_SIZE * CELL_PIXELS;
  let image = sharp(input)
    .flatten({ background: '#ffffff' })
    .extract({ left: crop.left, top: crop.top, width: crop.size, height: crop.size })
    .resize(side, side, { kernel: 'lanczos3' });
  if (sharpen > 0) image = image.sharpen({ sigma: sharpen });
  const pixels = await image.toColourspace('srgb').removeAlpha().raw().toBuffer();
  const mask = backgroundMask(pixels, side, threshold);

  const values = [];
  for (let row = 0; row < PORTRAIT_SIZE; row++) {
    for (let column = 0; column < PORTRAIT_SIZE; column++) {
      const samples = [];
      for (let y = row * CELL_PIXELS; y < (row + 1) * CELL_PIXELS; y++) {
        for (let x = column * CELL_PIXELS; x < (column + 1) * CELL_PIXELS; x++) {
          if (mask[y * side + x]) continue;
          const o = (y * side + x) * 3;
          samples.push(0.2126 * pixels[o] + 0.7152 * pixels[o + 1] + 0.0722 * pixels[o + 2]);
        }
      }
      if (samples.length < (CELL_PIXELS * CELL_PIXELS) / 2) {
        values.push(null);
        continue;
      }
      samples.sort((a, b) => a - b);
      const mean = samples.reduce((sum, v) => sum + v, 0) / samples.length;
      values.push(mean * (1 - detail) + percentile(samples, 0.2) * detail);
    }
  }

  const sorted = values.filter((v) => v !== null).sort((a, b) => a - b);
  if (sorted.length === 0) throw new Error('The crop contains only background');
  const low = percentile(sorted, clip);
  const high = percentile(sorted, 1 - clip);
  const rank = (v) => sorted.findIndex((s) => s >= v) / Math.max(1, sorted.length - 1);

  const shades = values.map((v) => {
    if (v === null) return EMPTY;
    const stretched = Math.min(1, Math.max(0, (v - low) / Math.max(1, high - low))) ** gamma;
    const toned = stretched * (1 - equalize) + rank(v) * equalize;
    return String(Math.min(PORTRAIT_SHADES - 1, Math.floor(toned * PORTRAIT_SHADES)));
  });

  return {
    size: PORTRAIT_SIZE,
    shades: PORTRAIT_SHADES,
    rows: Array.from({ length: PORTRAIT_SIZE },
      (_, row) => shades.slice(row * PORTRAIT_SIZE, (row + 1) * PORTRAIT_SIZE).join('')),
  };
}

export function validatePortrait(portrait) {
  const problems = [];
  if (portrait?.size !== PORTRAIT_SIZE) problems.push(`size must be ${PORTRAIT_SIZE}`);
  if (portrait?.shades !== PORTRAIT_SHADES) problems.push(`shades must be ${PORTRAIT_SHADES}`);
  if (portrait?.rows?.length !== PORTRAIT_SIZE) problems.push(`rows must hold ${PORTRAIT_SIZE} strings`);
  const row = new RegExp(`^[0-${PORTRAIT_SHADES - 1}.]{${PORTRAIT_SIZE}}$`);
  if (!portrait?.rows?.every((r) => row.test(r))) problems.push('each row needs 40 cells of 0-6 or "."');
  return problems;
}

/** Loads the committed grid. The original photo is not needed. */
export async function loadPortrait(path = PORTRAIT_PATH) {
  const portrait = JSON.parse(await readFile(path, 'utf8'));
  const problems = validatePortrait(portrait);
  if (problems.length) throw new Error(`Invalid portrait grid: ${problems.join('; ')}`);
  return portrait;
}
