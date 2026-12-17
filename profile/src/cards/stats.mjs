import { countOf, formatCount, formatDate, TOWER_BLOCKS, towerBlocks } from '../metrics.mjs';
import { createCard } from '../svg.mjs';
import { el } from '../xml.mjs';
import { SAMPLE_LABEL, sampleBadge } from './sample-badge.mjs';

export const HALF_HEIGHT = 450;
const WIDTH = 630;
const COLUMN = 113;
const LEFT = (WIDTH - 5 * COLUMN) / 2;
const BASE = 354;
const BLOCK = { width: 62, height: 18, gap: 4 };

export const statTowers = ({ contributions, totals }) => [
  { label: 'Commits', value: contributions.commits },
  { label: 'PRs', value: contributions.pullRequests },
  { label: 'Issues', value: contributions.issues },
  { label: 'Stars', value: totals.stars },
  { label: 'Repos', value: totals.publicRepos },
];

const altText = (config, data) => {
  const [commits, prs, issues, stars, repos] = statTowers(data).map((t) => t.value);
  return `${data.sample ? `${SAMPLE_LABEL}. ` : ''}GitHub statistics. Last 12 months: ${countOf(commits, 'commit')}, `
    + `${countOf(prs, 'pull request')}, ${countOf(issues, 'issue')}. Now: ${countOf(stars, 'star')}, `
    + `${countOf(repos, 'public repository', 'public repositories')}. Towers use a logarithmic scale.`;
};

export const statsCard = {
  name: 'stats',
  size: 'half',
  alt: altText,

  draw({ theme, config, data }) {
    const card = createCard({
      name: 'stats',
      theme,
      width: WIDTH,
      height: HALF_HEIGHT,
      title: `${data.sample ? `${SAMPLE_LABEL}: ` : ''}GitHub statistics`,
      description: altText(config, data),
      duration: config.animation.loopSeconds,
    });
    const { timeline } = card;
    card.add(card.heading('stats', data.sample ? 'log scale' : `as of ${formatDate(data.fetchedAt)}`, { x: 32 }));
    card.add(sampleBadge(card, data));

    const towers = statTowers(data);
    const max = Math.max(...towers.map((t) => t.value));
    towers.forEach((tower, i) => {
      const centre = LEFT + i * COLUMN + COLUMN / 2;
      const blocks = towerBlocks(tower.value, max);
      let markup = '';
      for (let level = 0; level < blocks; level++) {
        markup += el('rect', {
          x: centre - BLOCK.width / 2,
          y: BASE - (level + 1) * BLOCK.height - level * BLOCK.gap,
          width: BLOCK.width,
          height: BLOCK.height,
          rx: 4,
          fill: theme.levels[1 + Math.min(3, Math.floor((level / TOWER_BLOCKS) * 4))],
          ...timeline.animate('drop', i * 0.12 + level * 0.1),
        });
      }
      card.add(el('g', {}, markup));
      // The ground line stays, so an empty tower still reads as a tower of zero.
      card.add(el('rect', {
        x: centre - BLOCK.width / 2, y: BASE + 3, width: BLOCK.width, height: 4, rx: 2, fill: theme.levels[0],
      }));
      const top = BASE - blocks * (BLOCK.height + BLOCK.gap);
      card.add(card.text(formatCount(tower.value), {
        x: centre, y: top - 8, size: 26, weight: 700, anchor: 'middle',
        animate: timeline.animate('fade', Math.min(1.6, i * 0.12 + blocks * 0.1)),
      }));
      card.add(card.text(tower.label, { x: centre, y: BASE + 36, size: 20, weight: 700, anchor: 'middle' }));
    });

    // Which time window each group of towers belongs to.
    const window = (label, first, count) => {
      const x = LEFT + first * COLUMN + 10;
      const width = count * COLUMN - 20;
      return el('rect', { x, y: BASE + 50, width, height: 2, fill: theme.border })
        + card.text(label, { x: x + width / 2, y: BASE + 76, size: 18, fill: theme.muted, anchor: 'middle' });
    };
    card.add(window('last 12 months', 0, 3) + window('current total', 3, 2));
    return card;
  },
};
