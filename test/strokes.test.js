import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as shapes from '../dist/strokes.js';

const area = { x: 100, y: 50, width: 120, height: 24 };
const numbers = (path) => path.match(/-?[\d.]+/g).map(Number);
const points = (path) => {
  const all = numbers(path);
  return all.flatMap((x, i) => (i % 2 ? [] : [[x, all[i + 1]]]));
};

test('the package loads without a browser', async () => {
  const lib = await import('../dist/index.js');
  assert.deepEqual(Object.keys(lib).sort(), ['arrow', 'mark', 'markAll', 'note', 'showInOrder']);
});

test('the same seed gives the same shape, and another seed another one', () => {
  const draw = (seed) => shapes.circle(shapes.randomFrom(seed), area, 6);
  assert.equal(draw(7), draw(7));
  assert.notEqual(draw(7), draw(8));
});

test('no shape has a broken number, for many seeds and sizes', () => {
  const sizes = [area, { x: -5, y: -5, width: 0, height: 20 }, { x: 0, y: 0, width: 3000, height: 1 }];
  for (let seed = 0; seed < 200; seed++) {
    for (const size of sizes) {
      const random = shapes.randomFrom(seed);
      for (const shape of ['underline', 'circle', 'box', 'highlight', 'strike', 'cross', 'brackets']) {
        for (const path of [shapes[shape](random, size, 6)].flat()) assert.doesNotMatch(path, /NaN|Infinity|e-/);
      }
    }
  }
});

test('an underline is below the text and as wide as it', () => {
  for (let seed = 0; seed < 100; seed++) {
    const all = points(shapes.underline(shapes.randomFrom(seed), area, 2));
    for (const [, y] of all) assert.ok(y > 72 && y < 81, `${y}`);
    assert.ok(all[0][0] < 100 && all.at(-1)[0] > 220);
  }
});

test('a circle goes around the middle of all sides', () => {
  for (let seed = 0; seed < 100; seed++) {
    const all = points(shapes.circle(shapes.randomFrom(seed), area, 6));
    const [xs, ys] = [all.map(([x]) => x), all.map(([, y]) => y)];
    assert.ok(Math.min(...xs) < 100 && Math.max(...xs) > 220);
    assert.ok(Math.min(...ys) < 50 && Math.max(...ys) > 74);
  }
});

test('an arrow starts at one box and its tip ends at the other', () => {
  const to = { x: 400, y: 200, width: 60, height: 40 };
  for (const bend of [-0.5, 0, 0.5]) {
    const [line, head] = shapes.arrow(shapes.randomFrom(3), area, to, 8, bend);
    const [start, end, tip] = [points(line)[0], points(line).at(-1), points(head)[1]];
    assert.deepEqual(end, tip);
    const inside = ([x, y], one, gap) =>
      x >= one.x - gap && x <= one.x + one.width + gap && y >= one.y - gap && y <= one.y + one.height + gap;
    assert.ok(inside(start, area, 8.1) && !inside(start, area, 7.8));
    assert.ok(inside(end, to, 8.1) && !inside(end, to, 7.8));
  }
});

test('boxes that touch get no arrow', () => {
  assert.deepEqual(shapes.arrow(shapes.randomFrom(1), area, { ...area, x: 225 }, 8, 0), []);
});

test('words on one line become one box', () => {
  const lines = shapes.joinLines([
    { x: 0, y: 0, width: 50, height: 20 },
    { x: 55, y: 3, width: 40, height: 14 },
    { x: 0, y: 24, width: 30, height: 20 },
    { x: 9, y: 24, width: 0, height: 20 },
  ]);
  assert.deepEqual(lines, [
    { x: 0, y: 0, width: 95, height: 20 },
    { x: 0, y: 24, width: 30, height: 20 },
  ]);
});
