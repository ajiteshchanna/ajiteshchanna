// Temporary design-system demonstration. It uses a seeded random pattern, not real data.
import { textWidth } from '../font.mjs';
import { seededRandom, weightedIndex } from '../random.mjs';
import { createCard, gridLayout } from '../svg.mjs';
import { el } from '../xml.mjs';

const ALT = 'Design system demonstration: sample contribution squares, colour swatches, type samples and tiles';

export const demoCard = {
  name: 'demo-design-system',
  size: 'full',
  alt: ALT,

  draw({ theme, config }) {
    const card = createCard({
      name: 'demo-design-system',
      theme,
      width: 1280,
      height: 640,
      title: 'Design system demonstration',
      description: ALT,
      duration: config.animation.loopSeconds,
    });
    const { timeline } = card;

    card.add(card.heading('design-system', 'node profile/render.mjs'));
    card.add(card.text('Sample data · random pattern', {
      x: 1240, y: 48, size: 16, fill: theme.muted, anchor: 'end',
    }));

    // Contribution grid: empty squares stay put, filled squares form left to right.
    const random = seededRandom('demo-contributions');
    const columns = 52;
    const cells = gridLayout({ x: 40, y: 82, columns, count: columns * 7, cell: 19 });
    let squares = '';
    for (const cell of cells) {
      squares += card.square({ x: cell.x, y: cell.y, size: 19, fill: theme.levels[0] });
      const level = weightedIndex(random, [34, 24, 20, 14, 8]);
      if (level === 0) continue;
      const delay = timeline.stagger(cell.column * 7 + cell.row, columns * 7);
      squares += card.square({
        x: cell.x, y: cell.y, size: 19, fill: theme.levels[level], animate: timeline.animate('pop', delay),
      });
    }
    card.add(el('g', {}, squares));

    const swatches = (label, colours, y) => {
      card.add(card.text(label, { x: 40, y, size: 16, fill: theme.muted }));
      colours.forEach((colour, i) => {
        const x = 40 + i * 84;
        card.add(card.square({
          x, y: y + 14, size: 44, fill: colour, animate: timeline.animate('pop', timeline.stagger(i, colours.length)),
        }));
        card.add(card.text(colour, { x, y: y + 78, size: 13, fill: theme.muted }));
      });
    };
    swatches('contribution levels · 5', theme.levels, 278);
    swatches('portrait shades · 7', theme.portrait, 394);

    card.add(card.text('AJ pixel 0123456789', { x: 660, y: 302, size: 36, weight: 700 }));
    card.add(card.text('Bold 24 · section title', { x: 660, y: 348, size: 24, weight: 700 }));
    card.add(card.text('Regular 20 · body <tags> & "quotes"', {
      x: 660, y: 388, size: 20, animate: timeline.animate('fade', 0.4),
    }));
    card.add(card.text('Regular 16 · secondary text', {
      x: 660, y: 422, size: 16, fill: theme.muted, animate: timeline.animate('fade', 0.6),
    }));
    card.add(card.text('accent text', { x: 660, y: 456, size: 20, weight: 700, fill: theme.accentText }));
    card.add(card.square({ x: 672 + textWidth('accent text', 20), y: 442, size: 14, fill: theme.accent }));

    // Tile flips.
    gridLayout({ x: 40, y: 508, columns: 8, count: 8, cell: 143, gap: 8, cellHeight: 92 }).forEach((tile, i) => {
      const inner = card.panel({ x: tile.x, y: tile.y, width: 143, height: 92 })
        + card.square({ x: tile.x + 59, y: tile.y + 18, size: 24, fill: theme.levels[1 + (i % 4)] })
        + card.text(`tile ${String(i + 1).padStart(2, '0')}`, {
          x: tile.x + 71.5, y: tile.y + 72, size: 16, weight: 700, anchor: 'middle',
        });
      card.add(el('g', timeline.animate('flip', timeline.stagger(i, 8)), inner));
    });

    return card;
  },
};
