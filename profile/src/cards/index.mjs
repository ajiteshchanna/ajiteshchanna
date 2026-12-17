import { aboutCard } from './about.mjs';
import { demoCard } from './demo.mjs';
import { footerCard } from './footer.mjs';
import { headerCard } from './header.mjs';
import { languagesCard } from './languages.mjs';
import { projectCard, projectsHeadingCard } from './projects.mjs';
import { socialCard } from './social.mjs';
import { stackCard } from './stack.mjs';
import { statsCard } from './stats.mjs';
import { streakCard } from './streak.mjs';

/**
 * Production cards in display order. `size` is full, half or quarter; cards with an
 * `href` are wrapped in a link by the page that shows them.
 */
export const productionCards = (config) => [
  headerCard,
  aboutCard,
  stackCard,
  statsCard,
  languagesCard,
  streakCard,
  projectsHeadingCard,
  ...config.projects.map(projectCard),
  ...config.social.map(socialCard),
  footerCard,
];

/** Development-only cards: never part of the profile layout. */
export const fixtures = Object.freeze([demoCard]);
