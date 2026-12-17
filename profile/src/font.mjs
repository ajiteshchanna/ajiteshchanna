import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import subsetFont from 'subset-font';
import { FONTS_DIR } from './paths.mjs';

export const FONT_FILES = Object.freeze({ 400: 'JetBrainsMono-Regular.ttf', 700: 'JetBrainsMono-Bold.ttf' });
/** JetBrains Mono is monospaced: every glyph advances 600 of 1000 units. */
export const ADVANCE_EM = 0.6;

const cache = new Map();

function readFont(weight) {
  if (!FONT_FILES[weight]) throw new Error(`Unsupported font weight: ${weight}`);
  if (!cache.has(weight)) cache.set(weight, readFile(join(FONTS_DIR, FONT_FILES[weight])));
  return cache.get(weight);
}

export const textWidth = (value, size, letterSpacing = 0) =>
  [...String(value)].length * (size * ADVANCE_EM + letterSpacing);

/** Greedy word wrap for monospaced text. Words longer than a line are split. */
export function wrapText(value, size, maxWidth) {
  const perLine = Math.floor(maxWidth / (size * ADVANCE_EM));
  if (perLine < 1) throw new RangeError('maxWidth is narrower than one character');
  const lines = [];
  let line = '';
  for (let word of String(value).split(/\s+/).filter(Boolean)) {
    while ([...word].length > perLine) {
      if (line) { lines.push(line); line = ''; }
      lines.push([...word].slice(0, perLine).join(''));
      word = [...word].slice(perLine).join('');
    }
    const next = line ? `${line} ${word}` : word;
    if ([...next].length > perLine) { lines.push(line); line = word; } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

/** Returns an @font-face rule holding only the glyphs for `characters`. */
export async function fontFace({ family, weight, characters }) {
  const text = [...new Set(characters)].sort().join('');
  const subset = await subsetFont(await readFont(weight), text, { targetFormat: 'woff2' });
  return `@font-face{font-family:'${family}';font-weight:${weight};`
    + `src:url(data:font/woff2;base64,${subset.toString('base64')}) format('woff2')}`;
}
