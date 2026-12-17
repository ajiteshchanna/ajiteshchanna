import { el } from '../xml.mjs';

export const SAMPLE_LABEL = 'Sample data';

/** A solid label in the top right corner of any card that is not showing real data. */
export function sampleBadge(card, data) {
  if (!data.sample) return '';
  const { theme, width } = card;
  return el('rect', { x: width - 182, y: 28, width: 150, height: 30, rx: 8, fill: theme.text })
    + card.text(SAMPLE_LABEL, {
      x: width - 107, y: 49, size: 18, weight: 700, fill: theme.background, anchor: 'middle',
    });
}
