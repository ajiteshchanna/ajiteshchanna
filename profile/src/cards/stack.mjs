import { textWidth } from '../font.mjs';
import { getIcon } from '../icons.mjs';
import { createCard, gridLayout } from '../svg.mjs';
import { el } from '../xml.mjs';

const COLUMNS = 8;
const TILE = 136;
const GAP = 16;
const TOP = 86;
const ICON = 58;
const LABEL = 16;

const altText = ({ stack }) => `Technology stack: ${stack.join(', ')}.`;

export const stackCard = {
  name: 'stack',
  size: 'full',
  alt: altText,

  draw({ theme, config }) {
    const tools = config.stack;
    const rows = Math.ceil(tools.length / COLUMNS);
    const card = createCard({
      name: 'stack',
      theme,
      width: 1280,
      height: TOP + rows * TILE + (rows - 1) * GAP + 40,
      title: 'Technology stack',
      description: altText(config),
      duration: config.animation.loopSeconds,
    });
    const { timeline } = card;
    card.add(card.heading('stack', `ls ~/stack | wc -l  ${tools.length}`));

    gridLayout({ x: 40, y: TOP, columns: COLUMNS, count: tools.length, cell: TILE, gap: GAP }).forEach((tile, i) => {
      const name = tools[i];
      if (textWidth(name, LABEL) > TILE - 12) throw new RangeError(`Tool name is too long for a tile: ${name}`);
      const inner = card.panel({ x: tile.x, y: tile.y, width: TILE, height: TILE })
        + card.icon(getIcon(name), { x: tile.x + (TILE - ICON) / 2, y: tile.y + 26, size: ICON, fill: theme.accentText })
        + card.text(name, { x: tile.x + TILE / 2, y: tile.y + TILE - 22, size: LABEL, weight: 700, anchor: 'middle' });
      card.add(el('g', timeline.animate('flip', timeline.stagger(i, tools.length)), inner));
    });
    return card;
  },
};
