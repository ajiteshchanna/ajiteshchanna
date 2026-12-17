// Monochrome icons on a 24×24 grid, so every logo takes the theme colour.
// Brand marks come from simple-icons (CC0); the rest are simple original drawings.
import {
  siDocker, siFastapi, siGithub, siHuggingface, siLangchain, siMongodb, siNextdotjs,
  siPostgresql, siPython, siReact, siTailwindcss, siTensorflow, siTypescript,
} from 'simple-icons';

export const ICON_GRID = 24;

const brand = (icon) => Object.freeze({ paths: [icon.path], source: 'simple-icons' });
const drawn = (paths, { evenodd = false } = {}) => Object.freeze({ paths, evenodd, source: 'custom' });

const circle = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
/** A straight stroke of the given width, as a filled quadrilateral. */
function line(x1, y1, x2, y2, width) {
  const length = Math.hypot(x2 - x1, y2 - y1);
  const dx = +((-(y2 - y1) / length) * (width / 2)).toFixed(2);
  const dy = +(((x2 - x1) / length) * (width / 2)).toFixed(2);
  return `M${x1 + dx} ${y1 + dy}L${x2 + dx} ${y2 + dy}L${x2 - dx} ${y2 - dy}L${x1 - dx} ${y1 - dy}z`;
}

/** Vectors around a query point: similarity search. */
const neighbours = [[4, 5], [20, 4.5], [19.5, 19], [4.5, 18.5]];

const icons = {
  Python: brand(siPython),
  TypeScript: brand(siTypescript),
  TensorFlow: brand(siTensorflow),
  'Hugging Face': brand(siHuggingface),
  LangChain: brand(siLangchain),
  FastAPI: brand(siFastapi),
  React: brand(siReact),
  'Next.js': brand(siNextdotjs),
  'Tailwind CSS': brand(siTailwindcss),
  PostgreSQL: brand(siPostgresql),
  MongoDB: brand(siMongodb),
  Docker: brand(siDocker),
  GitHub: brand(siGithub),

  // Coffee cup with steam.
  Java: drawn([
    'M4 11h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z',
    'M17 12h1.5a3.5 3.5 0 0 1 0 7h-2.2l.9-1.8h1.3a1.7 1.7 0 0 0 0-3.4H17z',
    'M3 22h15v1.8H3z',
    'M8.3 9.4C6 7 10.3 5.600 8.500 2.600L10.200 1.8C12.600 5 8.500 6.300 10.100 8.700z',
    'M12.800 9.400C10.500 7 14.800 5.600 13 2.600L14.700 1.8C17.100 5 13 6.300 14.600 8.700z',
  ]),
  // Database cylinder.
  SQL: drawn([
    'M12 2c4.400 0 8 1.300 8 3s-3.600 3-8 3-8-1.300-8-3 3.600-3 8-3z',
    'M4 7.800c1.500 1.400 4.500 2.200 8 2.200s6.500-.8 8-2.200V11c0 1.700-3.600 3-8 3s-8-1.300-8-3z',
    'M4 14.200c1.500 1.400 4.500 2.200 8 2.200s6.500-.8 8-2.200V19c0 1.700-3.600 3-8 3s-8-1.300-8-3z',
  ]),
  FAISS: drawn([
    circle(12, 12, 3.6),
    ...neighbours.map(([x, y]) => circle(x, y, 2.6)),
    ...neighbours.map(([x, y]) => line(12, 12, x, y, 1.4)),
  ]),
  // Three rising bars.
  'Power BI': drawn([
    'M2.500 13h5v9.500h-5z',
    'M9.500 7.500h5v15h-5z',
    'M16.500 1.500h5v21h-5z',
  ]),

  LinkedIn: drawn([
    'M4 2h16a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z'
    + 'M5 9.500h3V19H5zM6.500 4.800a1.750 1.750 0 1 0 0 3.500a1.750 1.750 0 1 0 0-3.500z'
    + 'M10 9.500h2.900v1.300c.5-.9 1.6-1.6 3.1-1.6 2.3 0 3.2 1.400 3.200 3.900V19h-3v-5.200c0-1.300-.3-2.1-1.4-2.100-1.2 0-1.700.9-1.700 2.200V19H10z',
  ], { evenodd: true }),
  // Briefcase.
  Portfolio: drawn([
    'M9 2.500h6a2 2 0 0 1 2 2V7h3a2 2 0 0 1 2 2v3.500H2V9a2 2 0 0 1 2-2h3V4.500a2 2 0 0 1 2-2zM9 4.500V7h6V4.500z',
    'M2 14h8v2.500h4V14h8v5.500a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2z',
  ], { evenodd: true }),
  Email: drawn([
    'M2 4.500h20a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H2a1 1 0 0 1-1-1v-13a1 1 0 0 1 1-1z'
    + 'M3 6.500v2.300l9 6.200 9-6.200V6.500l-9 6.200z',
  ], { evenodd: true }),

  // Interface marks.
  repository: drawn([
    'M6 2h14v17H7a1.500 1.500 0 0 0 0 3h13v1.500H7a3 3 0 0 1-3-3V4a2 2 0 0 1 2-2zM8 5v11h1.800V5z',
  ], { evenodd: true }),
  external: drawn([
    'M4 6h7v2.500H6.500v9h9V13H18v7H4z',
    'M13 4h7v7h-2.500V8.300l-6.600 6.600-1.800-1.800 6.600-6.600H13z',
  ]),
};

/** Shown for a tool without its own logo: four contribution squares. */
const fallback = Object.freeze({
  paths: ['M3 3h8v8H3z', 'M13 3h8v8h-8z', 'M3 13h8v8H3z', 'M13 13h8v8h-8z'],
  source: 'fallback',
});

export const getIcon = (name) => (Object.hasOwn(icons, name) ? icons[name] : fallback);
