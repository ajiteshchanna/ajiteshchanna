import { languageShares } from '../metrics.mjs';
import { createCard, gridLayout } from '../svg.mjs';
import { el } from '../xml.mjs';
import { SAMPLE_LABEL, sampleBadge } from './sample-badge.mjs';
import { HALF_HEIGHT } from './stats.mjs';

const NAME_LIMIT = 18;
const shorten = (name) => (name.length > NAME_LIMIT ? `${name.slice(0, NAME_LIMIT - 1)}…` : name);

export function formatShare(share) {
  const percent = share * 100;
  return percent < 0.1 ? '<0.1%' : `${percent.toFixed(1)}%`;
}

const altText = (config, data) => {
  const shares = languageShares(data.languages);
  return `${data.sample ? `${SAMPLE_LABEL}. ` : ''}Languages by bytes in public non-fork repositories: `
    + `${shares.map((s) => `${s.name} ${formatShare(s.share)}`).join(', ') || 'no data yet'}.`;
};

export const languagesCard = {
  name: 'languages',
  size: 'half',
  alt: altText,

  draw({ theme, config, data }) {
    const card = createCard({
      name: 'languages',
      theme,
      width: 630,
      height: HALF_HEIGHT,
      title: `${data.sample ? `${SAMPLE_LABEL}: ` : ''}Languages`,
      description: altText(config, data),
      duration: config.animation.loopSeconds,
    });
    const { timeline } = card;
    card.add(card.heading('languages', 'by bytes', { x: 32 }));
    card.add(sampleBadge(card, data));

    const shares = languageShares(data.languages);
    // The colour of each square, in legend order.
    const owners = shares.flatMap((s, i) => Array(s.squares).fill(i));
    let grid = '';
    gridLayout({ x: 32, y: 92, columns: 10, count: 100, cell: 29 }).forEach((cell, i) => {
      grid += card.square({ x: cell.x, y: cell.y, size: 29, fill: theme.levels[0] });
      if (owners[i] === undefined) return;
      grid += card.square({
        x: cell.x, y: cell.y, size: 29, fill: theme.series[owners[i]],
        animate: timeline.animate('pop', timeline.stagger(i, 100)),
      });
    });
    card.add(el('g', {}, grid));

    if (shares.length === 0) {
      card.add(card.text('No language data yet', { x: 390, y: 250, size: 18, fill: theme.muted }));
      return card;
    }
    shares.forEach((share, i) => {
      const y = 100 + i * 54;
      card.add(el('g', timeline.animate('fade', 0.3 + i * 0.2),
        card.square({ x: 378, y, size: 18, fill: theme.series[i] })
        + card.text(shorten(share.name), { x: 406, y: y + 15, size: 19, weight: 700 })
        + card.text(formatShare(share.share), { x: 406, y: y + 39, size: 17, fill: theme.muted })));
    });
    return card;
  },
};
