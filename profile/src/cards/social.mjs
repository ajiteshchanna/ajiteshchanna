import { getIcon } from '../icons.mjs';
import { createCard } from '../svg.mjs';
import { el } from '../xml.mjs';
import { slug } from './projects.mjs';

const WIDTH = 240;
const HEIGHT = 138;
const SQUARES = 9;

export function socialCard(link) {
  const name = `link-${slug(link.name)}`;
  return {
    name,
    size: 'quarter',
    href: link.url,
    alt: link.name,

    draw({ theme, config }) {
      const card = createCard({
        name,
        theme,
        width: WIDTH,
        height: HEIGHT,
        title: link.name,
        duration: config.animation.loopSeconds,
      });
      const { timeline } = card;

      card.add(card.icon(getIcon(link.name), { x: (WIDTH - 44) / 2, y: 18, size: 44, fill: theme.accentText }));
      card.add(card.text(link.name, { x: WIDTH / 2, y: 96, size: 28, weight: 700, anchor: 'middle' }));

      let squares = '';
      const left = (WIDTH - (SQUARES * 18 - 6)) / 2;
      for (let i = 0; i < SQUARES; i++) {
        const square = { x: left + i * 18, y: 112, size: 12 };
        squares += card.square({ ...square, fill: theme.levels[0] });
        squares += card.square({
          ...square, fill: theme.levels[1 + (i % 4)], animate: timeline.animate('pop', timeline.stagger(i, SQUARES)),
        });
      }
      card.add(el('g', {}, squares));
      return card;
    },
  };
}
