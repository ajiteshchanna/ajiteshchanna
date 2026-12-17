import assert from 'node:assert/strict';
import test from 'node:test';
import { createTimeline, MIN_FINISHED_SHARE } from '../src/anim.mjs';

test('accepts 10-14 second loops only', () => {
  for (const duration of [10, 12, 14]) assert.ok(createTimeline({ prefix: 'p', duration }));
  for (const duration of [9.9, 14.1]) assert.throws(() => createTimeline({ prefix: 'p', duration }), RangeError);
});

test('cards stay complete for most of the loop', () => {
  for (const duration of [10, 12, 14]) {
    assert.ok(createTimeline({ prefix: 'p', duration }).finishedShare >= MIN_FINISHED_SHARE);
  }
  assert.throws(() => createTimeline({ prefix: 'p', duration: 10, maxDelay: 5 }), /complete only/);
});

test('stagger spreads delays and rejects bad input', () => {
  const timeline = createTimeline({ prefix: 'p', maxDelay: 1.6 });
  assert.deepEqual([0, 1, 2].map((i) => timeline.stagger(i, 3)), [0, 0.8, 1.6]);
  assert.equal(timeline.stagger(0, 1), 0);
  assert.throws(() => timeline.animate('pop', 2.5), RangeError);
  assert.throws(() => timeline.animate('spin'), /Unknown effect/);
});

test('motion CSS sits inside a no-preference query and hides nothing by default', () => {
  const timeline = createTimeline({ prefix: 'p' });
  assert.equal(timeline.css(), '');
  assert.deepEqual(timeline.animate('flip', 1), { class: 'p-a0' });
  assert.deepEqual(timeline.animate('flip', 1.01), { class: 'p-a0' }, 'near-equal delays share keyframes');
  timeline.animate('pop');
  const css = timeline.css();
  assert.ok(css.startsWith('@media (prefers-reduced-motion:no-preference){'));
  assert.ok(css.endsWith('}'));
  assert.match(css, /@keyframes p-a0\{0%,8\.333%\{opacity:0;transform:scaleX\(0\)\}/);
  assert.match(css, /@keyframes p-a1/);
  assert.match(css, /12s cubic-bezier\([^)]+\) infinite\}/);
});

test('a 12s card is complete for 75-80% of the loop', () => {
  const { finishedShare } = createTimeline({ prefix: 'p' });
  assert.ok(finishedShare >= 0.75 && finishedShare <= 0.8, String(finishedShare));
});

test('every element is hidden again before the loop restarts', () => {
  for (const duration of [10, 12, 14]) {
    const timeline = createTimeline({ prefix: 'p', duration });
    timeline.animate('pop', timeline.maxDelay);
    const exitEnd = Number(/([\d.]+)%,100%/.exec(timeline.css())[1]);
    assert.ok(exitEnd < 100 && (exitEnd / 100) * duration >= timeline.clearStart);
  }
});

test('placeholders and glints are the inverse of content', () => {
  const timeline = createTimeline({ prefix: 'p' });
  timeline.placeholder(0.6);
  timeline.glint(3);
  assert.match(timeline.css(), /p-a0\{0%,5%\{opacity:1\}/);
  assert.match(timeline.css(), /p-a1\{0%,25%\{opacity:0\}/);
  assert.throws(() => timeline.glint(11.5), RangeError);
});
