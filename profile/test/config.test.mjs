import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { loadConfig, validateConfig } from '../src/config.mjs';

const config = await loadConfig();

test('the repository config is valid', () => {
  assert.deepEqual(validateConfig(config), []);
});

test('invalid values are reported', () => {
  const broken = structuredClone(config);
  broken.animation.loopSeconds = 30;
  broken.identity.headerName = 'ajitesh channa';
  broken.stack.pop();
  broken.projects[0].url = 'javascript:alert(1)';
  const problems = validateConfig(broken).join('\n');
  for (const word of ['loopSeconds', 'headerName', 'stack', 'url']) assert.match(problems, new RegExp(word));
});

test('preserved text matches the original README', async () => {
  const readme = await readFile(new URL('../../backup/README.original.md', import.meta.url), 'utf8');
  const plain = readme.replace(/\*/g, '');
  const preserved = [
    config.identity.intro, config.identity.tagline,
    config.about.summary, config.about.approach, config.about.question, config.about.values,
    ...config.about.interests.map((i) => i.detail),
    ...config.experience.flatMap((e) => [e.organization, e.role, e.period, e.summary, ...e.highlights]),
    ...config.leadership.flatMap((l) => [l.title, l.detail]),
    ...config.certifications.map((c) => c.title),
    config.creative.intro, config.creative.closing, ...config.creative.interests,
    ...[...config.projects, ...config.currentlyBuilding].flatMap((p) => [p.description, p.disclaimer].filter(Boolean)),
    ...Object.values(config.technicalSkills).flat(),
    ...config.engineeringPhilosophy,
    config.connect,
  ];
  for (const text of preserved) assert.ok(plain.includes(text), `not in the original README: ${text}`);
});

test('unavailable repositories are not linked', () => {
  assert.doesNotMatch(JSON.stringify(config), /github\.com\/ajiteshchanna\/(WrappedIT|GeetKaar)/);
});
