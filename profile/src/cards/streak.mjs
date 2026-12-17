import { calendarLayout, countOf, formatCount, formatDate, monthName, plural, streaks } from '../metrics.mjs';
import { createCard } from '../svg.mjs';
import { el } from '../xml.mjs';
import { SAMPLE_LABEL, sampleBadge } from './sample-badge.mjs';

const WIDTH = 1280;
const GRID = { top: 130, pitch: 22, cell: 18 };
const CALENDAR_DONE = 0.8;
const GLINT_AT = 2.6;

const days = (n) => countOf(n, 'day');
export function streakRange(streak) {
  if (streak.length === 0) return 'no active days';
  const start = `${streak.openStart ? 'on or before ' : ''}${formatDate(streak.start)}`;
  return streak.length === 1 ? start : `${start} – ${formatDate(streak.end)}`;
}

function summary(data) {
  const calendar = data.contributions.days;
  return {
    total: data.contributions.total,
    first: calendar[0][0],
    last: calendar.at(-1)[0],
    ...streaks(calendar),
  };
}

const altText = (config, data) => {
  const s = summary(data);
  return `${data.sample ? `${SAMPLE_LABEL}. ` : ''}Contribution calendar, ${formatDate(s.first)} to ${formatDate(s.last)}: `
    + `${countOf(s.total, 'contribution')}. Current streak ${days(s.current.length)}. `
    + `Longest streak ${days(s.longest.length)}, ${streakRange(s.longest)}.`;
};

export const streakCard = {
  name: 'streak',
  size: 'full',
  alt: altText,

  draw({ theme, config, data }) {
    const card = createCard({
      name: 'streak',
      theme,
      width: WIDTH,
      height: 472,
      title: `${data.sample ? `${SAMPLE_LABEL}: ` : ''}Contribution streak`,
      description: altText(config, data),
      duration: config.animation.loopSeconds,
    });
    const { timeline } = card;
    const s = summary(data);
    const { cells, columns, months } = calendarLayout(data.contributions.days);
    const left = (WIDTH - (columns * GRID.pitch - (GRID.pitch - GRID.cell))) / 2;
    const at = (cell) => ({ x: left + cell.column * GRID.pitch, y: GRID.top + cell.row * GRID.pitch });

    card.add(card.heading('streak', `git log ${formatDate(s.first)} .. ${formatDate(s.last)}`));
    card.add(sampleBadge(card, data));
    for (const month of months) {
      card.add(card.text(monthName(month.month), {
        x: left + month.column * GRID.pitch, y: GRID.top - 12, size: 17, fill: theme.muted,
      }));
    }

    // Empty squares stay; active days form week by week.
    let empty = '';
    const weeks = Array.from({ length: columns }, () => '');
    for (const cell of cells) {
      empty += card.square({ ...at(cell), size: GRID.cell, fill: theme.levels[0] });
      if (cell.level > 0) weeks[cell.column] += card.square({ ...at(cell), size: GRID.cell, fill: theme.levels[cell.level] });
    }
    card.add(el('g', {}, empty));
    weeks.forEach((squares, column) => {
      if (!squares) return;
      card.add(el('g', timeline.animate('appear', (column / Math.max(1, columns - 1)) * CALENDAR_DONE), squares));
    });

    // The longest streak then lights up one day after another.
    const streakCells = s.longest.length
      ? cells.filter((c) => c.date >= s.longest.start && c.date <= s.longest.end) : [];
    streakCells.forEach((cell, i) => {
      const position = streakCells.length > 1 ? i / (streakCells.length - 1) : 0;
      const { x, y } = at(cell);
      card.add(el('rect', {
        x: x + 1, y: y + 1, width: GRID.cell - 2, height: GRID.cell - 2, rx: 3,
        fill: 'none', stroke: theme.text, 'stroke-width': 2,
        ...timeline.animate('appear', CALENDAR_DONE + 0.1 + position * (timeline.maxDelay - CALENDAR_DONE - 0.1)),
      }));
      card.add(el('g', { opacity: 0, ...timeline.glint(GLINT_AT + position * 1.5, { peak: 0.8 }) },
        card.square({ x, y, size: GRID.cell, fill: theme.shine })));
    });

    // Legend.
    const legendY = GRID.top + 7 * GRID.pitch + 8;
    const right = left + columns * GRID.pitch - 4;
    let legend = card.square({ x: left, y: legendY, size: 14, fill: theme.levels[0] })
      + el('rect', { x: left + 1, y: legendY + 1, width: 12, height: 12, rx: 2, fill: 'none', stroke: theme.text, 'stroke-width': 2 })
      + card.text('outlined: longest streak', { x: left + 24, y: legendY + 13, size: 16, fill: theme.muted })
      + card.text('less', { x: right - 158, y: legendY + 13, size: 16, fill: theme.muted, anchor: 'end' })
      + card.text('more', { x: right, y: legendY + 13, size: 16, fill: theme.muted, anchor: 'end' });
    theme.levels.forEach((fill, i) => { legend += card.square({ x: right - 148 + i * 20, y: legendY, size: 14, fill }); });
    card.add(el('g', {}, legend));

    const columnsOfNumbers = [
      { value: formatCount(s.total), label: plural(s.total, 'contribution'), note: 'in the range above' },
      { value: days(s.current.length), label: 'current streak', note: `as of ${formatDate(s.last)}` },
      { value: days(s.longest.length), label: 'longest streak', note: streakRange(s.longest) },
    ];
    columnsOfNumbers.forEach((item, i) => {
      const x = WIDTH / 6 + (i * WIDTH) / 3;
      card.add(el('g', timeline.animate('fade', 0.9 + i * 0.25),
        card.text(item.value, { x, y: 374, size: 44, weight: 700, anchor: 'middle', fill: theme.accentText })
        + card.text(item.label, { x, y: 412, size: 22, weight: 700, anchor: 'middle' })
        + card.text(item.note, { x, y: 444, size: 18, fill: theme.muted, anchor: 'middle' })));
    });
    return card;
  },
};
