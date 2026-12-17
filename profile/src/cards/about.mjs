import { createHash } from 'node:crypto';
import { textWidth } from '../font.mjs';
import { createCard } from '../svg.mjs';
import { el } from '../xml.mjs';

const WIDTH = 1280;
const ROW = { first: 112, pitch: 52 };
const GRAPH_X = 40;
const NODE = 16;
const SIZE = { hash: 20, message: 22, date: 18 };
const HEAD_LABEL = '(HEAD -> main)';
const ENTRY_GAP = 0.3;

/** Decorative id derived from the entry text. It is not a repository commit. */
export const decorativeHash = ({ date, message }) =>
  createHash('sha1').update(`${date}\n${message}`).digest('hex').slice(0, 7);

const altText = ({ about }) =>
  `About, shown as a git log: ${about.log.map((e) => `${e.date}: ${e.message}`).join('; ')}.`;

export const aboutCard = {
  name: 'about',
  size: 'full',
  alt: altText,

  draw({ theme, config }) {
    const entries = config.about.log;
    const card = createCard({
      name: 'about',
      theme,
      width: WIDTH,
      height: ROW.first + (entries.length - 1) * ROW.pitch + 50,
      title: `About ${config.identity.fullName}`,
      description: altText(config),
      duration: config.animation.loopSeconds,
    });
    const { timeline } = card;
    card.add(card.heading('about', 'git log --graph'));

    const centre = GRAPH_X + NODE / 2;
    const delayOf = (index) => Math.min(index * ENTRY_GAP, timeline.maxDelay);

    // The branch line, one segment between each pair of commits.
    for (let i = 0; i < entries.length - 1; i++) {
      card.add(el('rect', {
        x: centre - 2, y: ROW.first + i * ROW.pitch - 7 + NODE / 2,
        width: 4, height: ROW.pitch - NODE, fill: theme.accent,
        ...timeline.animate('grow', delayOf(i), { length: ENTRY_GAP }),
      }));
    }

    entries.forEach((entry, i) => {
      const y = ROW.first + i * ROW.pitch;
      const head = i === 0;
      card.add(el('rect', {
        x: GRAPH_X + (head ? 1.5 : 0), y: y - 15 + (head ? 1.5 : 0),
        width: head ? NODE - 3 : NODE, height: head ? NODE - 3 : NODE, rx: 3,
        fill: head ? theme.background : theme.accent,
        ...(head && { stroke: theme.accent, 'stroke-width': 3 }),
        ...timeline.animate('pop', delayOf(i)),
      }));

      let x = GRAPH_X + NODE + 24;
      let text = card.text(decorativeHash(entry), { x, y, size: SIZE.hash, fill: theme.muted });
      x += textWidth('0000000 ', SIZE.hash);
      if (head) {
        text += card.text(HEAD_LABEL, { x, y, size: SIZE.message, weight: 700, fill: theme.accentText });
        x += textWidth(`${HEAD_LABEL} `, SIZE.message);
      }
      text += card.text(entry.message, { x, y, size: SIZE.message });

      const dateWidth = textWidth(entry.date, SIZE.date);
      if (x + textWidth(entry.message, SIZE.message) > WIDTH - 40 - dateWidth - 24) {
        throw new RangeError(`About entry is too long for one line: "${entry.message}"`);
      }
      text += card.text(entry.date, { x: WIDTH - 40, y, size: SIZE.date, fill: theme.muted, anchor: 'end' });
      card.add(el('g', timeline.animate('fade', delayOf(i)), text));
    });

    return card;
  },
};
