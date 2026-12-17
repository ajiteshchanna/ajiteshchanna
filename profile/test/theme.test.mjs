import assert from 'node:assert/strict';
import test from 'node:test';
import { productionCards } from '../src/cards/index.mjs';
import { contrast, hexToRgb, luminance } from '../src/color.mjs';
import { loadConfig, validateConfig } from '../src/config.mjs';
import { renderCards } from '../src/render-cards.mjs';
import { DEFAULT_PALETTE, paletteNames, palettes, themeNames, themes, themesFor } from '../src/theme.mjs';

const APPROVED = {
  'blood-red': {
    dark: ['#100708', '#4D101B', '#FCE8EB', '#C4959E', '#250D12', '#5E1422', '#801526', '#B91C32', '#ED4055'],
    light: ['#FFF4F5', '#E8BCC5', '#380B14', '#75404A', '#F5DDE1', '#EAB0BB', '#D96A7E', '#BC304B', '#850D25'],
  },
  blue: {
    dark: ['#080F1E', '#20344C', '#E6F4FF', '#8BA8C4', '#132338', '#163F63', '#17699A', '#219BD4', '#52D9FF'],
    light: ['#F0F6FC', '#CBDCEB', '#10243A', '#526D86', '#DDEAF4', '#B2D9EF', '#69B6E3', '#167DBB', '#104B80'],
  },
};

test('Blood Red is active, with blue kept as an alternative', async () => {
  assert.equal(DEFAULT_PALETTE, 'blood-red');
  assert.equal((await loadConfig()).palette, 'blood-red');
  assert.equal(themes, palettes['blood-red']);
  assert.deepEqual(paletteNames, ['blood-red', 'blue']);
  assert.throws(() => themesFor('green'), /Unknown palette/);
  const problems = validateConfig({ ...await loadConfig(), palette: 'green' });
  assert.deepEqual(problems, ['palette must be one of: blood-red, blue']);
});

test('the palette setting decides the colours that are drawn', async () => {
  const config = await loadConfig();
  const definitions = productionCards(config).filter((card) => card.name === 'footer');
  for (const palette of paletteNames) {
    const outputs = await renderCards({ ...config, palette }, { definitions });
    themeNames.forEach((name, i) => assert.ok(outputs[i].svg.includes(palettes[palette][name].background)));
  }
});

test('the Blood Red cards contain no blue', async () => {
  const config = await loadConfig();
  const outputs = await renderCards({ ...config, palette: 'blood-red' }, { definitions: productionCards(config) });
  assert.equal(outputs.length, 32);
  for (const { file, svg } of outputs) {
    for (const [colour] of svg.matchAll(/#[0-9a-f]{6}\b|#[0-9a-f]{3}\b/gi)) {
      const hex = colour.length === 4 ? colour.replace(/[0-9a-f]/gi, '$&$&') : colour;
      const [r, g, b] = hexToRgb(hex);
      // Blue may never lead; only magenta-leaning reds may carry much of it.
      assert.ok(b <= r, `${file}: ${colour}`);
    }
  }
});

for (const palette of paletteNames) {
  test(`${palette}: approved colours are used`, () => {
    const pick = (t) => [t.background, t.border, t.text, t.muted, ...t.levels];
    assert.deepEqual(themeNames, ['dark', 'light']);
    for (const name of themeNames) assert.deepEqual(pick(palettes[palette][name]), APPROVED[palette][name]);
    assert.deepEqual(Object.keys(palettes[palette].dark), Object.keys(palettes[palette].light));
  });

  for (const theme of Object.values(palettes[palette])) {
    test(`${palette} ${theme.name}: seven distinct portrait shades, dark to bright`, () => {
      assert.equal(theme.portrait.length, 7);
      assert.equal(new Set(theme.portrait).size, 7);
      const values = theme.portrait.map(luminance);
      assert.deepEqual(values, [...values].sort((a, b) => a - b));
      assert.equal(new Set(theme.series).size, 6);
    });

    test(`${palette} ${theme.name}: text is readable (WCAG AA)`, () => {
      for (const colour of [theme.text, theme.muted, theme.accentText]) {
        assert.ok(contrast(colour, theme.background) >= 4.5, `${colour} on ${theme.background}`);
      }
      // Logos and tags sit on the empty-square colour.
      assert.ok(contrast(theme.text, theme.levels[0]) >= 4.5);
      assert.ok(contrast(theme.accentText, theme.levels[0]) >= 3);
    });
  }
}
