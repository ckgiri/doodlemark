export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

type Point = readonly [x: number, y: number];
type Random = () => number;

/** Gives the same numbers for the same seed, so a mark keeps its look when the page changes size. */
export function randomFrom(seed: number): Random {
  let state = Math.floor(seed) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

const about = (random: Random, size: number) => (random() * 2 - 1) * size;
const round = (value: number) => Math.round(value * 10) / 10;

/** A smooth curve through all points (Catmull-Rom, written as cubic curves). */
function curve(points: readonly Point[]): string {
  const at = (index: number) => points[Math.min(Math.max(index, 0), points.length - 1)] as Point;
  let path = `M${round(at(0)[0])} ${round(at(0)[1])}`;
  for (let i = 0; i < points.length - 1; i++) {
    const [before, start, end, after] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const numbers = [
      start[0] + (end[0] - before[0]) / 6,
      start[1] + (end[1] - before[1]) / 6,
      end[0] - (after[0] - start[0]) / 6,
      end[1] - (after[1] - start[1]) / 6,
      end[0],
      end[1],
    ];
    path += `C${numbers.map(round).join(' ')}`;
  }
  return path;
}

function line(random: Random, [x1, y1]: Point, [x2, y2]: Point, shake = 1.6): string {
  const length = Math.hypot(x2 - x1, y2 - y1) || 1;
  const parts = Math.min(Math.max(Math.round(length / 70), 2), 12);
  const size = Math.min(shake, length / 25);
  const points: Point[] = [];
  for (let i = 0; i <= parts; i++) {
    const inside = i > 0 && i < parts;
    const along = (i + (inside ? about(random, 0.2) : 0)) / parts;
    const aside = about(random, size);
    points.push([
      x1 + (x2 - x1) * along - ((y2 - y1) / length) * aside,
      y1 + (y2 - y1) * along + ((x2 - x1) / length) * aside,
    ]);
  }
  return curve(points);
}

export function underline(random: Random, box: Box, gap: number): string {
  const y = box.y + box.height + gap;
  return line(random, [box.x - 2, y + about(random, 1.5)], [box.x + box.width + 2, y + about(random, 1.5)]);
}

export function strike(random: Random, box: Box): string {
  const y = box.y + box.height * 0.54;
  return line(random, [box.x - 3, y + about(random, 1.5)], [box.x + box.width + 3, y + about(random, 1.5)]);
}

export function highlight(random: Random, box: Box): string {
  const y = box.y + box.height / 2;
  return line(random, [box.x - 3, y + about(random, 1)], [box.x + box.width + 3, y + about(random, 1)], 0.8);
}

export function circle(random: Random, box: Box, gap: number): string {
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  const wide = box.width * 0.54 + gap + Math.min(box.height, 24) * 0.4;
  const high = box.height / 2 + gap;
  const start = -2.3 + about(random, 0.25);
  const turn = Math.PI * 2 + 0.45 + random() * 0.3;
  const parts = 14;
  const points: Point[] = [];
  for (let i = 0; i <= parts; i++) {
    const angle = start + (turn * i) / parts;
    // The pen drifts outwards, so the end does not meet the start.
    const size = 0.97 + (0.08 * i) / parts + about(random, 0.015);
    points.push([x + Math.cos(angle) * wide * size, y + Math.sin(angle) * high * size]);
  }
  return curve(points);
}

export function box(random: Random, area: Box, gap: number): string[] {
  const [left, top] = [area.x - gap, area.y - gap];
  const [right, bottom] = [area.x + area.width + gap, area.y + area.height + gap];
  const over = () => random() * 4;
  return [
    line(random, [left - over(), top], [right + over(), top]),
    line(random, [right, top - over()], [right, bottom + over()]),
    line(random, [right + over(), bottom], [left - over(), bottom]),
    line(random, [left, bottom + over()], [left, top - over()]),
  ];
}

export function cross(random: Random, area: Box, gap: number): string[] {
  const [left, top] = [area.x - gap, area.y - gap];
  const [right, bottom] = [area.x + area.width + gap, area.y + area.height + gap];
  return [line(random, [left, top], [right, bottom]), line(random, [right, top], [left, bottom])];
}

export function brackets(random: Random, area: Box, gap: number): string[] {
  const [top, bottom] = [area.y - gap / 2, area.y + area.height + gap / 2];
  const arm = Math.min(10, area.height / 3);
  const side = (x: number, inwards: number) => {
    const [a, b] = [x + about(random, 1), x + about(random, 1)];
    return `M${round(x + arm * inwards)} ${round(top + about(random, 1))}L${round(a)} ${round(top)}L${round(b)} ${round(bottom)}L${round(x + arm * inwards)} ${round(bottom + about(random, 1))}`;
  };
  return [side(area.x - gap, 1), side(area.x + area.width + gap, -1)];
}

const middle = (area: Box): Point => [area.x + area.width / 2, area.y + area.height / 2];

/** The point where a line from the middle of the box to `towards` leaves the box. */
function edge(area: Box, towards: Point, gap: number): Point {
  const [x, y] = middle(area);
  const [dx, dy] = [towards[0] - x, towards[1] - y];
  const part = Math.min(
    1,
    (area.width / 2 + gap) / (Math.abs(dx) || 1e-6),
    (area.height / 2 + gap) / (Math.abs(dy) || 1e-6),
  );
  return [x + dx * part, y + dy * part];
}

/** A bent arrow from one box to another: the line first, then the head. */
export function arrow(random: Random, from: Box, to: Box, gap: number, bend: number): string[] {
  const [a, b] = [middle(from), middle(to)];
  const control: Point = [
    (a[0] + b[0]) / 2 + (b[1] - a[1]) * bend * 0.5,
    (a[1] + b[1]) / 2 - (b[0] - a[0]) * bend * 0.5,
  ];
  const start = edge(from, control, gap);
  const end = edge(to, control, gap);
  const length = Math.hypot(end[0] - start[0], end[1] - start[1]);
  // Boxes that are too close would give an arrow that points backwards.
  const forward = (end[0] - start[0]) * (b[0] - a[0]) + (end[1] - start[1]) * (b[1] - a[1]) > 0;
  if (length < 8 || !forward) return [];

  // The bend is taken again between the real ends, so short arrows between large boxes look right.
  const pull: Point = [
    (start[0] + end[0]) / 2 + (end[1] - start[1]) * bend * 0.5,
    (start[1] + end[1]) / 2 - (end[0] - start[0]) * bend * 0.5,
  ];
  const points: Point[] = [];
  for (let i = 0; i <= 5; i++) {
    const t = i / 5;
    const shake = i > 0 && i < 4 ? Math.min(1.5, length / 40) : 0;
    const on = (axis: 0 | 1) =>
      (1 - t) ** 2 * start[axis] + 2 * t * (1 - t) * pull[axis] + t ** 2 * end[axis] + about(random, shake);
    points.push([on(0), on(1)]);
  }
  const angle = Math.atan2(end[1] - pull[1], end[0] - pull[0]);
  const size = Math.min(14, length * 0.4);
  const wing = (turn: number): Point => {
    const long = size * (1 + about(random, 0.12));
    return [end[0] - Math.cos(angle + turn) * long, end[1] - Math.sin(angle + turn) * long];
  };
  const [left, right] = [wing(0.5 + about(random, 0.08)), wing(-0.5 + about(random, 0.08))];
  const text = (point: Point) => point.map(round).join(' ');
  return [curve(points), `M${text(left)}L${text(end)}L${text(right)}`];
}

/** Joins the boxes of words into one box for each line of text. */
export function joinLines(boxes: readonly Box[]): Box[] {
  const lines: Box[] = [];
  for (const next of boxes) {
    if (next.width <= 0 || next.height <= 0) continue;
    const same = lines.find((one) => {
      const shared = Math.min(one.y + one.height, next.y + next.height) - Math.max(one.y, next.y);
      return shared > Math.min(one.height, next.height) / 2;
    });
    if (same) Object.assign(same, around([same, next]));
    else lines.push({ x: next.x, y: next.y, width: next.width, height: next.height });
  }
  return lines;
}

/** The smallest box around all boxes. */
export function around(boxes: readonly Box[]): Box {
  const x = Math.min(...boxes.map((one) => one.x));
  const y = Math.min(...boxes.map((one) => one.y));
  const right = Math.max(...boxes.map((one) => one.x + one.width));
  const bottom = Math.max(...boxes.map((one) => one.y + one.height));
  return { x, y, width: right - x, height: bottom - y };
}
