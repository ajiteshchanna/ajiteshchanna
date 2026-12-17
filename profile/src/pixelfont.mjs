// 5×7 pixel letters. Each glyph is seven rows of five cells; "#" is a lit square.

export const GLYPH_WIDTH = 5;
export const GLYPH_HEIGHT = 7;

const glyph = (rows) => Object.freeze(rows.split(' '));

export const glyphs = Object.freeze({
  A: glyph('.###. #...# #...# ##### #...# #...# #...#'),
  B: glyph('####. #...# #...# ####. #...# #...# ####.'),
  C: glyph('.###. #...# #.... #.... #.... #...# .###.'),
  D: glyph('####. #...# #...# #...# #...# #...# ####.'),
  E: glyph('##### #.... #.... ####. #.... #.... #####'),
  F: glyph('##### #.... #.... ####. #.... #.... #....'),
  G: glyph('.###. #...# #.... #.### #...# #...# .####'),
  H: glyph('#...# #...# #...# ##### #...# #...# #...#'),
  I: glyph('##### ..#.. ..#.. ..#.. ..#.. ..#.. #####'),
  J: glyph('..### ...#. ...#. ...#. ...#. #..#. .##..'),
  K: glyph('#...# #..#. #.#.. ##... #.#.. #..#. #...#'),
  L: glyph('#.... #.... #.... #.... #.... #.... #####'),
  M: glyph('#...# ##.## #.#.# #.#.# #...# #...# #...#'),
  N: glyph('#...# ##..# #.#.# #..## #...# #...# #...#'),
  O: glyph('.###. #...# #...# #...# #...# #...# .###.'),
  P: glyph('####. #...# #...# ####. #.... #.... #....'),
  Q: glyph('.###. #...# #...# #...# #.#.# #..#. .##.#'),
  R: glyph('####. #...# #...# ####. #.#.. #..#. #...#'),
  S: glyph('.#### #.... #.... .###. ....# ....# ####.'),
  T: glyph('##### ..#.. ..#.. ..#.. ..#.. ..#.. ..#..'),
  U: glyph('#...# #...# #...# #...# #...# #...# .###.'),
  V: glyph('#...# #...# #...# #...# #...# .#.#. ..#..'),
  W: glyph('#...# #...# #...# #.#.# #.#.# #.#.# .#.#.'),
  X: glyph('#...# #...# .#.#. ..#.. .#.#. #...# #...#'),
  Y: glyph('#...# #...# .#.#. ..#.. ..#.. ..#.. ..#..'),
  Z: glyph('##### ....# ...#. ..#.. .#... #.... #####'),
});

/**
 * Lays a word out on a cell grid with one blank column between letters.
 * Returns the grid width and the lit cells as {column, row}.
 */
export function layoutWord(word) {
  const lit = [];
  [...word].forEach((letter, index) => {
    const rows = glyphs[letter];
    if (!rows) throw new Error(`No pixel glyph for "${letter}"`);
    rows.forEach((line, row) => [...line].forEach((cell, column) => {
      if (cell === '#') lit.push({ column: index * (GLYPH_WIDTH + 1) + column, row });
    }));
  });
  return { columns: word.length * (GLYPH_WIDTH + 1) - 1, rows: GLYPH_HEIGHT, lit };
}
