import assert from 'node:assert/strict';
import test from 'node:test';
import { contrast, luminance } from '../src/color.mjs';
import { themeNames, themes } from '../src/theme.mjs';

test('both themes have the same shape', () => {
  assert.deepEqual(themeNames, ['dark', 'light']);
  assert.deepEqual(Object.keys(themes.dark), Object.keys(themes.light));
});

test('approved colours are used', () => {
  const pick = (t) => [t.background, t.border, t.text, t.muted, ...t.levels];
  assert.deepEqual(pick(themes.dark),
    ['#080F1E', '#20344C', '#E6F4FF', '#8BA8C4', '#132338', '#163F63', '#17699A', '#219BD4', '#52D9FF']);
  assert.deepEqual(pick(themes.light),
    ['#F0F6FC', '#CBDCEB', '#10243A', '#526D86', '#DDEAF4', '#B2D9EF', '#69B6E3', '#167DBB', '#104B80']);
});

for (const theme of Object.values(themes)) {
  test(`${theme.name}: seven distinct portrait shades, dark to bright`, () => {
    assert.equal(theme.portrait.length, 7);
    assert.equal(new Set(theme.portrait).size, 7);
    const values = theme.portrait.map(luminance);
    assert.deepEqual(values, [...values].sort((a, b) => a - b));
  });

  test(`${theme.name}: text is readable (WCAG AA)`, () => {
    for (const colour of [theme.text, theme.muted, theme.accentText]) {
      assert.ok(contrast(colour, theme.background) >= 4.5, `${colour} on ${theme.background}`);
    }
  });
}
