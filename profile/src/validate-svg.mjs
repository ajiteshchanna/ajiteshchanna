import sharp from 'sharp';

/** Returns a list of problems; an empty list means the SVG is valid and self-contained. */
export async function validateSvg(svg) {
  const problems = [];
  const check = (ok, message) => { if (!ok) problems.push(message); };

  check(svg.startsWith('<svg '), 'must start with <svg>');
  check(svg.includes('xmlns="http://www.w3.org/2000/svg"'), 'missing SVG namespace');
  check(/viewBox="0 0 [\d.]+ [\d.]+"/.test(svg), 'missing viewBox');
  check(/<title id="[^"]+">[^<]+<\/title>/.test(svg), 'missing accessible title');
  check(!/<(script|foreignObject|image|iframe)\b/i.test(svg), 'contains a disallowed element');
  check(!/<[^>]*\son[a-z]+\s*=/i.test(svg), 'contains an event handler');
  check(!/@import/i.test(svg), 'contains @import');

  for (const [, target] of svg.matchAll(/url\(\s*['"]?([^'")]+)/g)) {
    check(target.startsWith('data:') || target.startsWith('#'), `external url(): ${target.slice(0, 60)}`);
  }
  for (const [, target] of svg.matchAll(/\s(?:xlink:)?href="([^"]*)"/g)) {
    check(target.startsWith('#'), `external href: ${target}`);
  }

  const ids = [...svg.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
  check(new Set(ids).size === ids.length, 'duplicate ids');

  // librsvg parses with libxml2, so a successful rasterisation proves the XML is well formed.
  try {
    await sharp(Buffer.from(svg), { density: 24 }).png().toBuffer();
  } catch (error) {
    problems.push(`not parseable: ${error.message.trim()}`);
  }
  return problems;
}
