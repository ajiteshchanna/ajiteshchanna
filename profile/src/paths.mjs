import { fileURLToPath } from 'node:url';

const at = (relative) => fileURLToPath(new URL(relative, import.meta.url));

export const CONFIG_PATH = at('../config.json');
export const README_PATH = at('../../README.md');
export const CARDS_DIR = at('../cards/');
export const FONTS_DIR = at('../assets/fonts/');
export const PORTRAIT_PATH = at('../data/portrait.json');
export const AVATAR_PATH = at('../avatar.webp');
export const DATA_PATH = at('../data/github.json');
