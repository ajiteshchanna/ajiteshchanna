import { textWidth, wrapText } from '../font.mjs';
import { getIcon } from '../icons.mjs';
import { createCard } from '../svg.mjs';
import { el } from '../xml.mjs';

// Every project card has the same size and the same fixed rows, so pairs line up.
export const PROJECT_WIDTH = 630;
export const PROJECT_HEIGHT = 340;
const PAD = 32;
const INNER = PROJECT_WIDTH - PAD * 2;

export const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/**
 * A short ornamental ramp. It repeats in a fixed pattern so it cannot be mistaken
 * for a record of activity.
 */
function ornament(card, { x, y, count, size, gap, start = 0 }) {
  const { theme, timeline } = card;
  let markup = '';
  for (let i = 0; i < count; i++) {
    const square = { x: x + i * (size + gap), y, size };
    markup += card.square({ ...square, fill: theme.levels[0] });
    markup += card.square({
      ...square,
      fill: theme.levels[1 + (i % 4)],
      animate: timeline.animate('pop', start + timeline.stagger(i, count) * (1 - start / timeline.maxDelay)),
    });
  }
  return el('g', {}, markup);
}

export const projectsHeadingCard = {
  name: 'projects',
  size: 'full',
  alt: 'Featured projects',

  draw({ theme, config }) {
    const card = createCard({
      name: 'projects',
      theme,
      width: 1280,
      height: 92,
      title: 'Featured projects',
      duration: config.animation.loopSeconds,
    });
    card.add(card.heading('projects', `ls ~/featured | wc -l  ${config.projects.length}`, { y: 53 }));
    card.add(ornament(card, { x: 1240 - (16 * 22 - 6), y: 38, count: 16, size: 16, gap: 6 }));
    return card;
  },
};

const projectAlt = (project) =>
  [`${project.name}: ${project.card.description}`, `${project.card.language}; ${project.card.tags.join(', ')}.`,
    project.disclaimer].filter(Boolean).join(' ');

export function projectCard(project) {
  const name = `project-${slug(project.name)}`;
  return {
    name,
    size: 'half',
    href: project.url,
    alt: projectAlt(project),

    draw({ theme, config }) {
      const card = createCard({
        name,
        theme,
        width: PROJECT_WIDTH,
        height: PROJECT_HEIGHT,
        title: project.name,
        description: projectAlt(project),
        duration: config.animation.loopSeconds,
      });
      const { timeline } = card;

      card.add(card.icon(getIcon('repository'), { x: PAD, y: 34, size: 30, fill: theme.accentText }));
      card.add(card.text(project.name, { x: PAD + 44, y: 60, size: 30, weight: 700 }));
      card.add(card.icon(getIcon('external'), {
        x: PROJECT_WIDTH - PAD - 26, y: 36, size: 26, fill: theme.muted,
      }));

      const description = wrapText(project.card.description, 21, INNER);
      if (description.length > 3) throw new RangeError(`Description is too long: ${project.name}`);
      description.forEach((line, i) => {
        card.add(card.text(line, {
          x: PAD, y: 108 + i * 30, size: 21, animate: timeline.animate('fade', 0.3 + i * 0.15),
        }));
      });

      if (project.disclaimer) {
        const lines = wrapText(project.disclaimer, 18, INNER - 26);
        if (lines.length > 2) throw new RangeError(`Disclaimer is too long: ${project.name}`);
        let notice = el('rect', { x: PAD, y: 186, width: 4, height: 50, rx: 2, fill: theme.accent });
        lines.forEach((line, i) => {
          notice += card.text(line, { x: PAD + 18, y: 205 + i * 26, size: 18, weight: 700, fill: theme.accentText });
        });
        card.add(el('g', timeline.animate('fade', 0.75), notice));
      }

      // Language marker and tags.
      let row = card.square({ x: PAD, y: 261, size: 14, fill: theme.accent })
        + card.text(project.card.language, { x: PAD + 24, y: 274, size: 18, fill: theme.muted });
      card.add(el('g', timeline.animate('fade', 0.9), row));

      const widths = project.card.tags.map((tag) => textWidth(tag, 17) + 26);
      let x = PROJECT_WIDTH - PAD - widths.reduce((sum, w) => sum + w, 0) - 10 * (widths.length - 1);
      if (x < PAD + 24 + textWidth(project.card.language, 18) + 16) {
        throw new RangeError(`Tags do not fit beside the language: ${project.name}`);
      }
      project.card.tags.forEach((tag, i) => {
        const pill = card.panel({ x, y: 250, width: widths[i], height: 36, radius: 8 })
          + card.text(tag, { x: x + widths[i] / 2, y: 274, size: 17, anchor: 'middle' });
        card.add(el('g', timeline.animate('flip', 1 + i * 0.2), pill));
        x += widths[i] + 10;
      });

      card.add(ornament(card, { x: PAD, y: 308, count: 29, size: 14, gap: 5.7, start: 0.2 }));
      return card;
    },
  };
}
