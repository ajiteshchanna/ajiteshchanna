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

export const themes = Object.freeze({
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
});

export const themeNames = Object.freeze(Object.keys(themes));
