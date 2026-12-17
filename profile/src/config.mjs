import { readFile } from 'node:fs/promises';
import { CONFIG_PATH } from './paths.mjs';
import { paletteNames } from './theme.mjs';

export const MIN_LOOP_SECONDS = 10;
export const MAX_LOOP_SECONDS = 14;

const isText = (value) => typeof value === 'string' && value.trim().length > 0;

function isWebUrl(value) {
  try {
    return ['https:', 'mailto:'].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

/** Returns a list of problems; an empty list means the config is valid. */
export function validateConfig(config) {
  const problems = [];
  const need = (ok, message) => { if (!ok) problems.push(message); };

  need(config?.palette === undefined || paletteNames.includes(config.palette),
    `palette must be one of: ${paletteNames.join(', ')}`);

  const loop = config?.animation?.loopSeconds;
  need(Number.isFinite(loop) && loop >= MIN_LOOP_SECONDS && loop <= MAX_LOOP_SECONDS,
    `animation.loopSeconds must be between ${MIN_LOOP_SECONDS} and ${MAX_LOOP_SECONDS}`);

  for (const key of ['username', 'fullName', 'headerName', 'role', 'location', 'tagline']) {
    need(isText(config?.identity?.[key]), `identity.${key} is required`);
  }
  need(/^[A-Z]{1,8}$/.test(config?.identity?.headerName ?? ''), 'identity.headerName must be 1-8 letters A-Z');

  const log = config?.about?.log;
  need(log?.length >= 1 && log.length <= 8, 'about.log needs 1-8 entries');
  for (const entry of log ?? []) {
    need(isText(entry.date) && isText(entry.message), 'each about.log entry needs a date and a message');
  }

  const crop = config?.portrait?.crop;
  need(['left', 'top', 'size'].every((key) => Number.isInteger(crop?.[key]) && crop[key] >= 0) && crop?.size > 0,
    'portrait.crop needs whole numbers left, top and size');
  for (const key of ['threshold', 'sharpen', 'detail', 'clip', 'gamma', 'equalize']) {
    need(Number.isFinite(config?.portrait?.[key]), `portrait.${key} must be a number`);
  }

  need(config?.stack?.length === 16, 'stack must list exactly 16 tools');
  need(new Set(config?.stack).size === config?.stack?.length, 'stack must not repeat tools');

  need(config?.projects?.length === 4, 'projects must list exactly 4 entries');
  for (const project of config?.projects ?? []) {
    need(isText(project.name) && isText(project.description), 'each project needs a name and description');
    need(isWebUrl(project.url), `project "${project.name}" needs an https url`);
    need(project.stack?.length > 0, `project "${project.name}" needs a stack`);
    need(isText(project.card?.description) && isText(project.card?.language) && project.card?.tags?.length === 3,
      `project "${project.name}" needs card.description, card.language and three card.tags`);
  }
  for (const entry of config?.currentlyBuilding ?? []) {
    need(entry.url === undefined || isWebUrl(entry.url), `"${entry.name}" has an invalid url`);
  }
  need(config?.social?.length === 4, 'social must list exactly 4 links');
  for (const link of config?.social ?? []) {
    need(isText(link.name) && isWebUrl(link.url), `social link "${link.name}" has an invalid url`);
  }

  for (const key of ['experience', 'leadership', 'certifications']) {
    need(config?.[key]?.length > 0, `${key} must not be empty`);
  }
  return problems;
}

export async function loadConfig(path = CONFIG_PATH) {
  const config = JSON.parse(await readFile(path, 'utf8'));
  const problems = validateConfig(config);
  if (problems.length) throw new Error(`Invalid config:\n- ${problems.join('\n- ')}`);
  return config;
}
