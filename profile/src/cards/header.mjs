import { textWidth } from '../font.mjs';
import { layoutWord } from '../pixelfont.mjs';
import { EMPTY } from '../portrait.mjs';
import { seededRandom, weightedIndex } from '../random.mjs';
import { createCard } from '../svg.mjs';
import { el } from '../xml.mjs';

const PORTRAIT = { x: 40, y: 30, pitch: 9, cell: 7.8 };
const NAME = { x: 448, y: 72, pitch: 18, cell: 15, margin: 1 };
const PORTRAIT_GROUPS = 32;
const SWEEP_AT = 2.6;

const altText = ({ identity }) =>
  `${identity.fullName}: ${identity.role}. ${identity.location}. Pixel portrait and name made of contribution squares.`;

/** Portrait squares, formed in a diagonal ripple with a little deterministic jitter. */
function drawPortrait(card, portrait) {
  const { theme, timeline } = card;
  const random = seededRandom('portrait-build');
  const groups = Array.from({ length: PORTRAIT_GROUPS }, () => '');
  let empty = '';
  const span = portrait.size * 2 - 2;

  portrait.rows.forEach((line, row) => [...line].forEach((value, column) => {
    const square = {
      x: PORTRAIT.x + column * PORTRAIT.pitch,
      y: PORTRAIT.y + row * PORTRAIT.pitch,
      size: PORTRAIT.cell,
    };
    empty += card.square({ ...square, fill: theme.portraitEmpty });
    if (value === EMPTY) return;
    const position = ((column + row) / span) * 0.75 + random() * 0.25;
    const group = Math.min(PORTRAIT_GROUPS - 1, Math.floor(position * PORTRAIT_GROUPS));
    groups[group] += card.square({ ...square, fill: theme.portrait[Number(value)] });
  }));

  card.add(el('g', {}, empty));
  groups.forEach((squares, index) => {
    if (!squares) return;
    card.add(el('g', timeline.animate('appear', timeline.stagger(index, PORTRAIT_GROUPS)), squares));
  });
}

/** A random contribution graph that resolves into the name, column by column. */
function drawName(card, word) {
  const { theme, timeline } = card;
  const { columns: wordColumns, rows: wordRows, lit } = layoutWord(word);
  const columns = wordColumns + NAME.margin * 2;
  const rows = wordRows + NAME.margin * 2;
  const random = seededRandom(`name-noise:${word}`);
  const at = (column, row) => ({
    x: NAME.x + column * NAME.pitch,
    y: NAME.y + row * NAME.pitch,
    size: NAME.cell,
  });
  const litCells = new Set(lit.map((c) => `${c.column + NAME.margin},${c.row + NAME.margin}`));

  let empty = '';
  const noise = Array.from({ length: columns }, () => '');
  const letters = Array.from({ length: columns }, () => '');
  const shine = Array.from({ length: columns }, () => '');
  for (let column = 0; column < columns; column++) {
    for (let row = 0; row < rows; row++) {
      empty += card.square({ ...at(column, row), fill: theme.levels[0] });
      const level = weightedIndex(random, [40, 30, 20, 10]);
      if (level > 0) noise[column] += card.square({ ...at(column, row), fill: theme.levels[level] });
      if (litCells.has(`${column},${row}`)) {
        letters[column] += card.square({ ...at(column, row), fill: theme.accent });
        shine[column] += card.square({ ...at(column, row), fill: theme.shine });
      }
    }
  }

  card.add(el('g', {}, empty));
  for (let column = 0; column < columns; column++) {
    const delay = timeline.stagger(column, columns);
    if (noise[column]) card.add(el('g', { opacity: 0, ...timeline.placeholder(delay) }, noise[column]));
    if (!letters[column]) continue;
    card.add(el('g', timeline.animate('appear', delay), letters[column]));
    card.add(el('g', { opacity: 0, ...timeline.glint(SWEEP_AT + column * 0.025) }, shine[column]));
  }
  return { width: columns * NAME.pitch - (NAME.pitch - NAME.cell), height: rows * NAME.pitch };
}

export const headerCard = {
  name: 'header',
  size: 'full',
  alt: altText,

  draw({ theme, config, portrait }) {
    const { identity } = config;
    const card = createCard({
      name: 'header',
      theme,
      width: 1280,
      height: 420,
      title: identity.fullName,
      description: altText(config),
      duration: config.animation.loopSeconds,
    });
    const { timeline } = card;

    drawPortrait(card, portrait);
    const name = drawName(card, identity.headerName);

    const textY = NAME.y + name.height + 48;
    const roleSize = Math.min(26, Math.floor(name.width / textWidth(identity.role, 1)));
    card.add(card.text(identity.role, {
      x: NAME.x, y: textY, size: roleSize, weight: 700, animate: timeline.animate('fade', 1.2),
    }));

    const detailY = textY + 44;
    const handle = `@${identity.username}`;
    const handleX = NAME.x + 24 + textWidth(identity.location, 22) + 36;
    card.add(el('g', timeline.animate('fade', 1.45),
      card.square({ x: NAME.x, y: detailY - 14, size: 13, fill: theme.accent })
      + card.text(identity.location, { x: NAME.x + 24, y: detailY, size: 22, fill: theme.muted })
      + card.text(handle, { x: handleX, y: detailY, size: 22, fill: theme.accentText })));

    return card;
  },
};
