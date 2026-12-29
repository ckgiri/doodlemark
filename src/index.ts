import { draw, style, type Doodle, type DrawOptions } from './drawing.js';
import * as shapes from './strokes.js';
import type { Box } from './strokes.js';

export type { Doodle, DrawOptions } from './drawing.js';

export type MarkType = 'underline' | 'circle' | 'box' | 'highlight' | 'strike' | 'cross' | 'brackets';
export type Side = 'top' | 'right' | 'bottom' | 'left';

export interface MarkOptions extends DrawOptions {
  /** Space between the element and the mark in pixels. */
  gap?: number;
}

export interface ArrowOptions extends DrawOptions {
  /** Space between the elements and the arrow in pixels. Default: 8 */
  gap?: number;
  /** How much the arrow bends. 0 is straight, and a negative number bends to the other side. Default: 0.4 */
  bend?: number;
}

export interface NoteOptions extends ArrowOptions {
  /** Side of the element where the note goes. Another side is used when there is no space. Default: `'right'` */
  side?: Side;
  /** Space for the arrow between the element and the note in pixels. Default: 50 */
  distance?: number;
}

const types: readonly MarkType[] = ['underline', 'circle', 'box', 'highlight', 'strike', 'cross', 'brackets'];
const pen = '#e03e3e';

function check(element: Element, name: string): void {
  if (!(element instanceof Element)) throw new TypeError(`doodlemark: ${name} is not an element of the page`);
}

const seedOf = (options: DrawOptions) => options.seed ?? Math.random() * 2 ** 32;
const isEmpty = (area: DOMRectReadOnly) => area.width === 0 && area.height === 0;

/** The box of every piece of visible text. */
function textAreas(element: Element): DOMRect[] {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  const areas: DOMRect[] = [];
  while (walker.nextNode()) {
    if (!walker.currentNode.nodeValue?.trim()) continue;
    range.selectNodeContents(walker.currentNode);
    areas.push(...range.getClientRects());
  }
  return areas.filter((area) => area.width > 0 && area.height > 0);
}

/** A heading is as wide as the page, so its text is measured. A button is measured with its border. */
function areaOf(element: Element, measure: (area: DOMRectReadOnly) => Box): Box | null {
  const whole = element.getBoundingClientRect();
  if (isEmpty(whole)) return null;
  const { paddingLeft, borderLeftWidth, display } = getComputedStyle(element);
  const plain =
    parseFloat(paddingLeft) === 0 && parseFloat(borderLeftWidth) === 0 && /^(block|list-item)$/.test(display);
  const texts = plain ? textAreas(element) : [];
  return texts.length > 0 ? shapes.around(texts.map(measure)) : measure(whole);
}

function linesOf(element: Element, measure: (area: DOMRectReadOnly) => Box): Box[] {
  const whole = element.getBoundingClientRect();
  if (isEmpty(whole)) return [];
  const texts = textAreas(element);
  return shapes.joinLines((texts.length > 0 ? texts : [whole]).map(measure));
}

/** Says if the text is light, as on a dark page. */
function hasLightText(element: Element): boolean {
  const numbers = getComputedStyle(element)
    .color.match(/[\d.]+/g)
    ?.map(Number);
  if (!numbers || !/^rgb/.test(getComputedStyle(element).color)) {
    return matchMedia('(prefers-color-scheme: dark)').matches && getComputedStyle(element).colorScheme.includes('dark');
  }
  const [red = 0, green = 0, blue = 0] = numbers;
  return red * 0.3 + green * 0.59 + blue * 0.11 > 140;
}

/** Draws a mark on an element, as if with a pen. */
export function mark(element: Element, type: MarkType = 'underline', options: MarkOptions = {}): Doodle {
  check(element, 'the first value');
  if (!types.includes(type)) throw new TypeError(`doodlemark: "${type}" is not a mark. Use ${types.join(', ')}`);
  const seed = seedOf(options);
  const width = options.width ?? 2.5;
  const gap = options.gap ?? (type === 'underline' ? 2 : type === 'cross' ? 0 : 6);
  const behind = type === 'highlight';

  return draw({
    targets: [element],
    color: options.color ?? (behind ? '#ffe45c' : pen),
    options,
    behind,
    attach(layer) {
      element.after(layer);
      if (behind) style(layer, hasLightText(element) ? { opacity: '0.35' } : { 'mix-blend-mode': 'multiply' });
    },
    plan(measure) {
      const random = shapes.randomFrom(seed);
      if (type === 'underline' || type === 'strike' || type === 'highlight') {
        const lines = linesOf(element, measure);
        if (lines.length === 0) return null;
        return {
          strokes: lines.map((line) => shapes[type](random, line, gap)),
          width: behind ? (options.width ?? Math.max(...lines.map((line) => line.height))) : width,
        };
      }
      const area = areaOf(element, measure);
      if (!area) return null;
      const strokes = shapes[type](random, area, gap);
      return { strokes: typeof strokes === 'string' ? [strokes] : strokes, width };
    },
  });
}

/** Draws an arrow from one element to another. */
export function arrow(from: Element, to: Element, options: ArrowOptions = {}): Doodle {
  check(from, 'the first value');
  check(to, 'the second value');
  const seed = seedOf(options);
  const { gap = 8, bend = 0.4, width = 2.5, color = pen } = options;
  return draw({
    targets: [to, from],
    color,
    options,
    attach(layer) {
      let host = to.parentNode;
      while (host && (!host.contains(from) || host === from)) host = host.parentNode;
      (host && host !== document ? host : document.body).appendChild(layer);
    },
    plan(measure) {
      const [start, end] = [areaOf(from, measure), areaOf(to, measure)];
      if (!start || !end) return null;
      return { strokes: shapes.arrow(shapes.randomFrom(seed), start, end, gap, bend), width };
    },
  });
}

const opposite: Record<Side, Side> = { top: 'bottom', right: 'left', bottom: 'top', left: 'right' };

/** Writes a short note next to an element, with an arrow that points at it. */
export function note(element: Element, text: string, options: NoteOptions = {}): Doodle {
  check(element, 'the first value');
  const seed = seedOf(options);
  const { gap = 8, width = 2.5, color = pen, side = 'right', distance = 50 } = options;

  const label = document.createElement('span');
  label.textContent = text;
  style(label, {
    display: 'block',
    position: 'absolute',
    width: 'max-content',
    'max-width': 'var(--doodlemark-width, 200px)',
    margin: '0',
    padding: '0',
    border: '0',
    background: 'none',
    color,
    font: `var(--doodlemark-font, 600 18px/1.3 "Segoe Print", "Bradley Hand", "Chalkboard SE", "Comic Sans MS", cursive)`,
    'letter-spacing': 'normal',
    'text-align': 'center',
    'text-indent': '0',
    'text-transform': 'none',
    'white-space': 'pre-line',
  });

  return draw({
    targets: [element],
    color,
    options,
    note: label,
    attach: (layer) => element.after(layer),
    plan(measure) {
      const area = areaOf(element, measure);
      if (!area) return null;
      const size = { width: label.offsetWidth, height: label.offsetHeight };
      const page = document.documentElement;
      // The whole page, as far as people can scroll down, but only the visible width.
      const space = measure(new DOMRect(0, -scrollY, page.clientWidth, Math.max(page.scrollHeight, page.clientHeight)));
      const [right, bottom] = [area.x + area.width, area.y + area.height];
      const far = gap + distance;
      const fits: Record<Side, boolean> = {
        right: right + far + size.width <= space.x + space.width,
        left: area.x - far - size.width >= space.x,
        bottom: bottom + far + size.height <= space.y + space.height,
        top: area.y - far - size.height >= space.y,
      };
      const order: Side[] = [side, opposite[side], 'bottom', 'top', 'right', 'left'];
      const chosen = order.find((one) => fits[one]) ?? 'bottom';

      // The note stands a little to one side, so the arrow has a reason to bend.
      const place = { x: area.x + area.width / 2 - size.width / 2, y: area.y + area.height / 2 - size.height / 2 };
      const aside = Math.min(distance * 0.5, 30);
      if (chosen === 'right') Object.assign(place, { x: right + far, y: place.y + aside });
      if (chosen === 'left') Object.assign(place, { x: area.x - far - size.width, y: place.y + aside });
      if (chosen === 'bottom') Object.assign(place, { x: place.x + aside, y: bottom + far });
      if (chosen === 'top') Object.assign(place, { x: place.x + aside, y: area.y - far - size.height });
      place.x = Math.max(space.x + 4, Math.min(place.x, space.x + space.width - size.width - 4));

      const bend = options.bend ?? (chosen === 'right' || chosen === 'top' ? -0.45 : 0.45);
      const from = { ...place, ...size };
      return { strokes: shapes.arrow(shapes.randomFrom(seed), from, area, gap, bend), width, note: place };
    },
  });
}

/** Draws all elements that have `data-doodle` or `data-doodle-note`. Gives a function that removes the drawings. */
export function markAll(root: ParentNode = document, options: DrawOptions = {}): () => void {
  const drawn: Doodle[] = [];
  for (const element of root.querySelectorAll('[data-doodle], [data-doodle-note]')) {
    const data = (element as HTMLElement).dataset;
    const own: DrawOptions = data.doodleColor ? { ...options, color: data.doodleColor } : options;
    const { duration = 800, delay = 0 } = options;
    if (data.doodle !== undefined) drawn.push(mark(element, (data.doodle || 'underline') as MarkType, own));
    if (data.doodleNote) {
      const after = data.doodle === undefined ? delay : delay + duration;
      const more: NoteOptions = { ...own, delay: after };
      if (data.doodle !== undefined) more.gap = 16;
      if (data.doodleSide) more.side = data.doodleSide as Side;
      drawn.push(note(element, data.doodleNote, more));
    }
  }
  return () => {
    for (const one of drawn) one.remove();
  };
}

/** Draws one after the other. Create the drawings with `start: 'manual'`. */
export async function showInOrder(doodles: Iterable<Doodle>): Promise<void> {
  for (const doodle of doodles) await doodle.show();
}
