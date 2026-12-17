import { createTimeline } from './anim.mjs';
import { fontFace, textWidth } from './font.mjs';
import { ICON_GRID } from './icons.mjs';
import { hashString } from './random.mjs';
import { el, escapeXml, sanitize } from './xml.mjs';

export const SPACING = Object.freeze({ padding: 40, radius: 16, gap: 4 });

/** Positions for `count` items of equal size, row by row. */
export function gridLayout({ x, y, columns, count, cell, gap = SPACING.gap, cellHeight = cell }) {
  return Array.from({ length: count }, (_, i) => ({
    x: x + (i % columns) * (cell + gap),
    y: y + Math.floor(i / columns) * (cellHeight + gap),
    column: i % columns,
    row: Math.floor(i / columns),
  }));
}

/**
 * A card being drawn. All ids, class names, keyframes and font families are prefixed
 * with a deterministic uid so several cards can share one HTML document.
 */
export function createCard({ name, theme, width, height, title, description = '', duration = 12, maxDelay, exitSpread }) {
  const uid = `c${hashString(`${name}:${theme.name}`).toString(36)}`;
  const family = `${uid}-mono`;
  const timeline = createTimeline({
    prefix: uid,
    duration,
    ...(maxDelay !== undefined && { maxDelay }),
    ...(exitSpread !== undefined && { exitSpread }),
  });
  const body = [];
  const defs = [];
  const characters = new Map(); // weight -> Set
  let ids = 0;

  const card = {
    uid,
    theme,
    width,
    height,
    timeline,

    id: (label = 'n') => `${uid}-${label}${ids++}`,
    add(markup) { body.push(markup); return card; },
    define(markup) { defs.push(markup); return card; },

    /** A contribution square. */
    square({ x, y, size, fill, radius = Math.max(1.5, size * 0.18), animate }) {
      return el('rect', { x, y, width: size, height: size, rx: radius, fill, ...animate });
    },

    /** A rounded panel with a border, used for tiles. */
    panel({ x, y, width: w, height: h, fill = theme.levels[0], radius = 12, animate }) {
      return el('rect', { x, y, width: w, height: h, rx: radius, fill, stroke: theme.border, ...animate });
    },

    /** A monochrome icon from icons.mjs, scaled to `size`. */
    icon({ paths, evenodd }, { x, y, size, fill }) {
      return el('g', {
        transform: `translate(${x} ${y}) scale(${+(size / ICON_GRID).toFixed(4)})`,
        fill,
        'fill-rule': evenodd ? 'evenodd' : undefined,
      }, paths.map((d) => el('path', { d })));
    },

    text(value, { x, y, size = 18, weight = 400, fill = theme.text, anchor, letterSpacing, animate }) {
      const clean = sanitize(value);
      if (!characters.has(weight)) characters.set(weight, new Set());
      for (const character of clean) characters.get(weight).add(character);
      return el('text', {
        x, y, fill,
        'font-family': `'${family}',monospace`,
        'font-size': size,
        'font-weight': weight,
        'text-anchor': anchor,
        'letter-spacing': letterSpacing,
        'xml:space': 'preserve',
        ...animate,
      }, escapeXml(clean));
    },

    /** Section heading: accent square, bold label, muted command. */
    heading(label, command, { x = SPACING.padding, y = SPACING.padding + 8 } = {}) {
      let markup = card.square({ x, y: y - 13, size: 12, fill: theme.accent });
      markup += card.text(label, { x: x + 22, y, size: 20, weight: 700 });
      if (command) {
        markup += card.text(command, { x: x + 38 + textWidth(label, 20), y, size: 16, fill: theme.muted });
      }
      return markup;
    },

    async render() {
      const faces = [];
      for (const weight of [...characters.keys()].sort()) {
        faces.push(await fontFace({ family, weight, characters: characters.get(weight) }));
      }
      const titleId = `${uid}-title`;
      const descId = `${uid}-desc`;
      const frame = el('rect', {
        x: 0.5, y: 0.5, width: width - 1, height: height - 1,
        rx: SPACING.radius, fill: theme.background, stroke: theme.border,
      });
      const style = faces.join('') + timeline.css();
      return el('svg', {
        xmlns: 'http://www.w3.org/2000/svg',
        width, height,
        viewBox: `0 0 ${width} ${height}`,
        role: 'img',
        'aria-labelledby': description ? `${titleId} ${descId}` : titleId,
      }, [
        el('title', { id: titleId }, escapeXml(title)),
        description && el('desc', { id: descId }, escapeXml(description)),
        style && el('style', {}, style),
        defs.length > 0 && el('defs', {}, defs),
        frame,
        ...body,
      ].filter(Boolean).join('\n')) + '\n';
    },
  };
  return card;
}
