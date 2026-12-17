import { createCard } from '../svg.mjs';
import { el } from '../xml.mjs';

export const PUSH_COMMAND = 'git push origin main';
export const PUSH_RESULT = 'Everything up-to-date';
const SQUARES = 50;
const PITCH = 24;

const altText = ({ identity }) => `Terminal: ${PUSH_COMMAND}. ${PUSH_RESULT}. ${identity.tagline}`;

export const footerCard = {
  name: 'footer',
  size: 'full',
  alt: altText,

  // A drawing of a terminal; nothing is executed.
  draw({ theme, config }) {
    const card = createCard({
      name: 'footer',
      theme,
      width: 1280,
      height: 250,
      title: config.identity.tagline,
      description: altText(config),
      duration: config.animation.loopSeconds,
      // A longer build for the four-step sequence, with a quicker clear.
      maxDelay: 2,
      exitSpread: 0.2,
    });
    const { timeline } = card;

    card.add(el('g', timeline.animate('fade', 0),
      card.text('$', { x: 40, y: 62, size: 26, weight: 700, fill: theme.accentText })
      + card.text(PUSH_COMMAND, { x: 72, y: 62, size: 26 })));

    let bar = '';
    for (let i = 0; i < SQUARES; i++) {
      const square = { x: 42 + i * PITCH, y: 86, size: 20 };
      bar += card.square({ ...square, fill: theme.levels[0] });
      bar += card.square({
        ...square, fill: theme.accent, animate: timeline.animate('pop', 0.4 + (i / (SQUARES - 1)) * 1),
      });
    }
    card.add(el('g', {}, bar));

    card.add(card.text(PUSH_RESULT, {
      x: 40, y: 146, size: 24, fill: theme.muted, animate: timeline.animate('fade', 1.65),
    }));
    card.add(card.text(config.identity.tagline, {
      x: 640, y: 212, size: 30, weight: 700, anchor: 'middle', animate: timeline.animate('fade', 2),
    }));
    return card;
  },
};
