import { interpolate, luminance } from './color.mjs';

export const PORTRAIT_SHADES = 7;

function defineTheme({ name, background, border, text, muted, levels, accent, accentText, shine, portraitStops, portraitEmpty, series }) {
  // levels[0] is the empty square; levels[1..4] are increasing contribution intensity.
  // Portrait shades are ordered by image brightness (0 = darkest part of the photo), so
  // the face reads correctly on both backgrounds.
  const filled = portraitStops ?? levels.slice(1).sort((a, b) => luminance(a) - luminance(b));
  return Object.freeze({
    name,
    background,
    border,
    text,
    muted,
    accent,
    accentText,
    shine,
    portraitEmpty: portraitEmpty ?? levels[0],
    levels: Object.freeze([...levels]),
    series: Object.freeze([...series]),
    portrait: Object.freeze(interpolate(filled, PORTRAIT_SHADES)),
  });
}

// Every palette has a dark and a light theme. "palette" in profile/config.json picks one.
export const DEFAULT_PALETTE = 'blood-red';

export const palettes = Object.freeze({
  'blood-red': Object.freeze({
    dark: defineTheme({
      name: 'dark',
      background: '#100708',
      border: '#4D101B',
      text: '#FCE8EB',
      muted: '#C4959E',
      levels: ['#250D12', '#5E1422', '#801526', '#B91C32', '#ED4055'],
      accent: '#ED4055',
      accentText: '#ED4055',
      shine: '#FFF1F3',
      // Crimson, gold, blush, plum, orange and mauve: kept apart in lightness as well as
      // hue, so they stay distinct for red-green colour blindness.
      series: ['#ED4055', '#FFD374', '#FFC5EA', '#98397E', '#FE891E', '#CC89B5'],
      // Matched to the lightness of the blue portrait shades, so no facial detail is lost.
      portraitStops: ['#82172B', '#A33945', '#F14C63', '#FFADB0', '#FEE0E0'],
      portraitEmpty: '#1C0B0E',
    }),
    light: defineTheme({
      name: 'light',
      background: '#FFF4F5',
      border: '#E8BCC5',
      text: '#380B14',
      muted: '#75404A',
      levels: ['#F5DDE1', '#EAB0BB', '#D96A7E', '#BC304B', '#850D25'],
      accent: '#BC304B',
      accentText: '#850D25',
      shine: '#EAB0BB',
      series: ['#850D25', '#AC8205', '#DF57B9', '#A31583', '#865400', '#B16471'],
    }),
  }),
  blue: Object.freeze({
    dark: defineTheme({
      name: 'dark',
      background: '#080F1E',
      border: '#20344C',
      text: '#E6F4FF',
      muted: '#8BA8C4',
      levels: ['#132338', '#163F63', '#17699A', '#219BD4', '#52D9FF'],
      accent: '#52D9FF',
      accentText: '#52D9FF',
      shine: '#FFFFFF',
      // Categorical colours for the language grid, kept to cool hues.
      series: ['#52D9FF', '#2272C3', '#C4F1FF', '#8B7CF6', '#2DD4BF', '#56687F'],
      // On the dark card the portrait needs a wider range than the contribution levels:
      // a lifted darkest blue keeps hair visible, a pale cyan separates the features.
      portraitStops: ['#1A4A73', '#17699A', '#219BD4', '#52D9FF', '#C4F1FF'],
      portraitEmpty: '#0C1728',
    }),
    light: defineTheme({
      name: 'light',
      background: '#F0F6FC',
      border: '#CBDCEB',
      text: '#10243A',
      muted: '#526D86',
      levels: ['#DDEAF4', '#B2D9EF', '#69B6E3', '#167DBB', '#104B80'],
      accent: '#167DBB',
      accentText: '#104B80',
      shine: '#B2D9EF',
      series: ['#104B80', '#1E90D2', '#8ED0F2', '#6D4FC4', '#0F9D8A', '#8A9BAE'],
    }),
  }),
});

export const paletteNames = Object.freeze(Object.keys(palettes));

export function themesFor(palette = DEFAULT_PALETTE) {
  if (!Object.hasOwn(palettes, palette)) throw new Error(`Unknown palette: ${palette}`);
  return palettes[palette];
}

export const themes = themesFor();

export const themeNames = Object.freeze(Object.keys(themes));
