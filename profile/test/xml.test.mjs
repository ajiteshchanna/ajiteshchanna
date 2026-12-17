import assert from 'node:assert/strict';
import test from 'node:test';
import { el, escapeXml } from '../src/xml.mjs';

test('escapes the five XML entities', () => {
  assert.equal(escapeXml(`<a href="x">&'`), '&lt;a href=&quot;x&quot;&gt;&amp;&apos;');
});

test('removes characters XML cannot hold and keeps others', () => {
  assert.equal(escapeXml('a\u0000b\u000Bc\uD800d'), 'abcd');
  assert.equal(escapeXml('AI · 🎬'), 'AI · 🎬');
});

test('el escapes attributes and drops empty ones', () => {
  assert.equal(el('rect', { x: 1.23456, id: '"a"', skip: undefined }), '<rect x="1.235" id="&quot;a&quot;"/>');
});
