// CSS-only loop: build, hold, clear, rebuild.
//
// Build and clear have separate stagger windows, so each distinct build time gets its
// own keyframes. Base styles are never hidden, so anything that does not run the
// animation (static renderers, reduced motion) shows the finished card. Decoration
// that must not appear in the finished card carries opacity="0" as its base.

import { MAX_LOOP_SECONDS, MIN_LOOP_SECONDS } from './config.mjs';

export const MIN_FINISHED_SHARE = 0.7;

export const effects = Object.freeze({
  pop: { hidden: 'opacity:0;transform:scale(.2)', shown: 'opacity:1;transform:scale(1)', origin: 'center' },
  flip: { hidden: 'opacity:0;transform:scaleX(0)', shown: 'opacity:1;transform:scaleX(1)', origin: 'center' },
  grow: { hidden: 'opacity:0;transform:scaleY(0)', shown: 'opacity:1;transform:scaleY(1)', origin: 'top' },
  fade: { hidden: 'opacity:0;transform:translateY(8px)', shown: 'opacity:1;transform:translateY(0)' },
  appear: { hidden: 'opacity:0', shown: 'opacity:1' },
  drop: { hidden: 'opacity:0;transform:translateY(-36px)', shown: 'opacity:1;transform:translateY(0)' },
});

const round = (value) => +value.toFixed(3);
/** Delays are snapped to this step so that elements can share keyframes. */
const STEP = 0.05;
const snap = (value) => round(Math.round(value / STEP) * STEP);

export function createTimeline({
  prefix, duration = 12, maxDelay = 1.6, enter = 0.4, exit = 0.3, exitSpread = 0.5,
}) {
  if (!(duration >= MIN_LOOP_SECONDS && duration <= MAX_LOOP_SECONDS)) {
    throw new RangeError(`Loop duration must be ${MIN_LOOP_SECONDS}-${MAX_LOOP_SECONDS}s, got ${duration}`);
  }
  const buildEnd = round(maxDelay + enter);
  const clearStart = round(duration - 0.1 - exit - exitSpread);
  // Share of the loop during which every element is fully shown at once.
  const finishedShare = (clearStart - buildEnd) / duration;
  if (finishedShare < MIN_FINISHED_SHARE) {
    throw new RangeError(`Card is complete only ${Math.round(finishedShare * 100)}% of the loop; reduce maxDelay`);
  }

  const rules = new Map(); // key -> { name, css }
  const percent = (seconds) => `${round((seconds / duration) * 100)}%`;
  /** Elements that build later also clear later, within the shorter clear window. */
  const clearAt = (delay) => round(clearStart + (maxDelay ? Math.min(1, delay / maxDelay) : 0) * exitSpread);

  function register(key, body, origin) {
    if (!rules.has(key)) {
      const name = `${prefix}-a${rules.size}`;
      const box = origin ? `transform-box:fill-box;transform-origin:${origin};` : '';
      rules.set(key, {
        name,
        css: `.${name}{${box}animation:${name} ${duration}s cubic-bezier(.2,.8,.2,1) infinite}`
          + `@keyframes ${name}{${body}}`,
      });
    }
    return { class: rules.get(key).name };
  }

  function checkDelay(delay, length = enter) {
    if (delay < 0 || delay + length > buildEnd + STEP) {
      throw new RangeError(`Delay ${delay}s with length ${length}s does not fit the ${buildEnd}s build window`);
    }
  }

  return {
    duration,
    maxDelay,
    buildEnd,
    clearStart,
    finishedShare,

    /** Delay for item `index` of `count`, spread evenly over the stagger window. */
    stagger(index, count) {
      return count <= 1 ? 0 : round((index / (count - 1)) * maxDelay);
    },

    /** Attributes that animate an element. Do not combine with a `transform` attribute. */
    animate(effect, delay = 0, { length = enter } = {}) {
      if (!effects[effect]) throw new Error(`Unknown effect: ${effect}`);
      checkDelay(delay, length);
      const at = snap(delay);
      const { hidden, shown, origin } = effects[effect];
      return register(`${effect}|${at}|${length}`,
        `0%,${percent(at)}{${hidden}}`
        + `${percent(at + length)},${percent(clearAt(at))}{${shown}}`
        + `${percent(clearAt(at) + exit)},100%{${hidden}}`,
        origin);
    },

    /** Inverse of `appear`: visible while the card is unbuilt. Give the element opacity="0". */
    placeholder(delay = 0) {
      checkDelay(delay);
      const at = snap(delay);
      return register(`placeholder|${at}`,
        `0%,${percent(at)}{opacity:1}`
        + `${percent(at + enter)},${percent(clearAt(at))}{opacity:0}`
        + `${percent(clearAt(at) + exit)},100%{opacity:1}`);
    },

    /** A brief highlight during the hold. Give the element opacity="0". */
    glint(at, { length = 0.5, peak = 0.55 } = {}) {
      if (at < 0 || at + length > clearStart) throw new RangeError('Glint must finish before the clear');
      const start = snap(at);
      return register(`glint|${start}|${length}|${peak}`,
        `0%,${percent(start)}{opacity:0}${percent(start + length / 2)}{opacity:${peak}}`
        + `${percent(start + length)},100%{opacity:0}`);
    },

    css() {
      if (rules.size === 0) return '';
      return `@media (prefers-reduced-motion:no-preference){${[...rules.values()].map((r) => r.css).join('')}}`;
    },
  };
}
