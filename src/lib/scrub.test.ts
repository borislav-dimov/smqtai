import assert from 'node:assert/strict';
import { test } from 'node:test';
import { frames, scrub } from './scrub.ts';

test('crash reports carry no emails or numbers, and the stack no message', () => {
  assert.equal(scrub('Bad total 12.50 for ivan@mail.bg, card 4412'), 'Bad total #.# for # card #');
  assert.equal(scrub('x'.repeat(500)).length, 300);
  assert.equal(frames('Error: paid 12.50\n  for milk\n    at save (index.bundle:1:20)'), '    at save (index.bundle:1:20)');
  assert.equal(frames(undefined), '');
});
