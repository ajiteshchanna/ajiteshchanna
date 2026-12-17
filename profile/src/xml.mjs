// Characters that XML 1.0 does not allow at all, even escaped.
const INVALID = /[^\t\n\r -퟿-�\u{10000}-\u{10FFFF}]/gu;
const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };

export const sanitize = (value) => String(value).replace(INVALID, '');
export const escapeXml = (value) => sanitize(value).replace(/[&<>"']/g, (c) => ENTITIES[c]);

const format = (value) => (typeof value === 'number' ? +value.toFixed(3) : value);

/** Builds an element string. Attribute values are escaped; children must already be markup. */
export function el(tag, attributes = {}, children = '') {
  const attrs = Object.entries(attributes)
    .filter(([, value]) => value !== undefined && value !== null && value !== false)
    .map(([key, value]) => ` ${key}="${escapeXml(format(value))}"`)
    .join('');
  const content = Array.isArray(children) ? children.join('') : children;
  return content === '' ? `<${tag}${attrs}/>` : `<${tag}${attrs}>${content}</${tag}>`;
}
