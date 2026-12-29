import type { Box } from './strokes.js';

/** Controls one drawing. */
export interface Doodle {
  /** Draws it now. The promise ends when the drawing is complete, or was hidden or removed. */
  show(): Promise<void>;
  /** Clears it. `show()` draws it again. */
  hide(): void;
  /** Measures the page again. Needed only after moves that the browser does not report, such as inside a shadow root. */
  update(): void;
  /** Takes it off the page for good. */
  remove(): void;
}

export interface DrawOptions {
  /** Any CSS color, also `var(--name)`. */
  color?: string;
  /** Thickness of the pen in pixels. */
  width?: number;
  /** Milliseconds for the whole drawing. 0 shows it at once. Default: 800 */
  duration?: number;
  /** Milliseconds to wait before it starts. Default: 0 */
  delay?: number;
  /** `'view'` starts when the element scrolls into view, `'now'` at once, `'manual'` with `show()`. Default: `'view'` */
  start?: 'view' | 'now' | 'manual';
  /** Any number. The same number always gives the same shape. */
  seed?: number;
}

export interface Plan {
  strokes: string[];
  width: number;
  /** Place of the note, in the units of the layer. */
  note?: { x: number; y: number };
}

export interface Task {
  /** Elements that the drawing follows. The first one starts it when it scrolls into view. */
  targets: readonly Element[];
  /** Puts the layer into the page. */
  attach: (layer: HTMLElement) => void;
  /** Gives the strokes, or null when an element is not visible. */
  plan: (measure: (area: DOMRectReadOnly) => Box) => Plan | null;
  color: string;
  options: DrawOptions;
  note?: HTMLElement;
  /** Lets the text below stay readable. */
  behind?: boolean;
}

const drawings = new Set<() => void>();
let frame = 0;
const updateAll = () => {
  frame ||= requestAnimationFrame(() => {
    frame = 0;
    for (const update of [...drawings]) update();
  });
};

const isOwn = (node: Node) => node instanceof Element && node.closest('[data-doodlemark]') !== null;

// Inline text has no size events, so changes of the page are watched too.
let changes: MutationObserver | undefined;
const events = ['transitionend', 'animationend', 'load', 'toggle'];

function listen(update: () => void): () => void {
  if (drawings.size === 0) {
    changes = new MutationObserver((records) => {
      if (records.some((record) => !isOwn(record.target))) updateAll();
    });
    changes.observe(document, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['class', 'style', 'hidden', 'open'],
    });
    for (const name of events) document.addEventListener(name, updateAll, true);
    addEventListener('resize', updateAll);
    addEventListener('scroll', updateAll, { capture: true, passive: true });
    document.fonts?.addEventListener('loadingdone', updateAll);
  }
  drawings.add(update);
  return () => {
    drawings.delete(update);
    if (drawings.size > 0) return;
    changes?.disconnect();
    for (const name of events) document.removeEventListener(name, updateAll, true);
    removeEventListener('resize', updateAll);
    removeEventListener('scroll', updateAll, { capture: true });
    document.fonts?.removeEventListener('loadingdone', updateAll);
  };
}

/** Styles are set as properties, which a strict Content Security Policy allows. */
export function style(element: HTMLElement | SVGElement, values: Record<string, string>): void {
  for (const [name, value] of Object.entries(values)) element.style.setProperty(name, value, 'important');
}

const svgElement = <Name extends keyof SVGElementTagNameMap>(name: Name) =>
  document.createElementNS('http://www.w3.org/2000/svg', name);

export function draw({ targets, attach, plan, color, options, note, behind }: Task): Doodle {
  const { duration = 800, delay = 0, start = 'view' } = options;
  const first = targets[0] as Element;

  // The layer has no top or left, so it stays next to its neighbour when the page moves.
  const layer = document.createElement('span');
  layer.dataset.doodlemark = '';
  style(layer, {
    display: 'block',
    position: 'absolute',
    width: '1px',
    height: '1px',
    margin: '-1px 0 0 -1px',
    padding: '0',
    border: '0',
    float: 'none',
    transform: 'none',
    overflow: 'visible',
    'pointer-events': 'none',
    'z-index': '1',
  });
  const svg = svgElement('svg');
  svg.setAttribute('aria-hidden', 'true');
  style(svg, {
    display: 'block',
    position: 'absolute',
    inset: '0 auto auto 0',
    width: '1px',
    height: '1px',
    'max-width': 'none',
    margin: '0',
    overflow: 'visible',
  });
  layer.append(svg);
  if (note) layer.append(note);

  let visible = false;
  let last = '';
  let paths: SVGPathElement[] = [];
  let animations: Animation[] = [];

  const stop = () => {
    for (const animation of animations) animation.cancel();
    animations = [];
  };

  /** Draws the shapes without motion. Does nothing when nothing has moved. */
  const update = () => {
    if (!visible) return;
    if (!targets.every((target) => target.isConnected)) {
      layer.remove();
      last = '';
      return;
    }
    if (!layer.isConnected) attach(layer);
    const zero = layer.getBoundingClientRect();
    const scale = zero.width || 1;
    const result = plan((area) => ({
      x: (area.left - zero.left) / scale,
      y: (area.top - zero.top) / scale,
      width: area.width / scale,
      height: area.height / scale,
    }));
    if (note) {
      style(note, { visibility: result ? 'visible' : 'hidden' });
      if (result?.note) style(note, { left: `${result.note.x}px`, top: `${result.note.y}px` });
    }
    const key = JSON.stringify(result);
    if (key === last) return;
    last = key;

    const strokes = result?.strokes ?? [];
    // A change of size during the drawing keeps the running animations.
    if (strokes.length !== paths.length) {
      stop();
      paths = strokes.map(() => {
        const path = svgElement('path');
        style(path, {
          fill: 'none',
          stroke: color,
          'stroke-linecap': behind ? 'butt' : 'round',
          'stroke-linejoin': 'round',
        });
        return path;
      });
      svg.replaceChildren(...paths);
    }
    paths.forEach((path, index) => {
      path.setAttribute('d', strokes[index] as string);
      style(path, { 'stroke-width': `${result?.width ?? 0}px` });
    });
  };

  const animate = async () => {
    const still = duration <= 0 || matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (still && delay <= 0) return;
    const lengths = paths.map((path) => path.getTotalLength() || 1);
    const total = lengths.reduce((sum, length) => sum + length, 0);
    const wait = delay + (note && !still ? 250 : 0);
    let done = 0;
    if (note) {
      animations.push(
        note.animate([{ opacity: 0 }, { opacity: 1 }], { duration: still ? 0 : 250, delay, fill: 'backwards' }),
      );
    }
    paths.forEach((path, index) => {
      const length = lengths[index] as number;
      const dash = `${length + 1} ${length + 20}`;
      animations.push(
        path.animate(
          still
            ? [{ opacity: 0 }, { opacity: 1 }]
            : [
                { strokeDasharray: dash, strokeDashoffset: length + 10 },
                { strokeDasharray: dash, strokeDashoffset: 0 },
              ],
          {
            duration: still ? 0 : (duration * length) / total,
            delay: wait + (still ? 0 : (duration * done) / total),
            easing: 'ease-in-out',
            fill: 'backwards',
          },
        ),
      );
      done += length;
    });
    await Promise.allSettled(animations.map((animation) => animation.finished));
  };

  const sizes = new ResizeObserver(updateAll);
  let running: Promise<void> | undefined;
  let unlisten: (() => void) | undefined;
  let removed = false;

  const waiting = new IntersectionObserver((entries) => {
    if (entries.some((entry) => entry.isIntersecting)) void show();
  });

  function show(): Promise<void> {
    if (removed) return Promise.resolve();
    waiting.disconnect();
    if (visible) return running ?? Promise.resolve();
    visible = true;
    unlisten = listen(update);
    for (const target of [...targets, document.documentElement]) sizes.observe(target);
    update();
    return (running = animate());
  }

  function hide(): void {
    waiting.disconnect();
    visible = false;
    unlisten?.();
    unlisten = undefined;
    sizes.disconnect();
    stop();
    layer.remove();
    svg.replaceChildren();
    paths = [];
    last = '';
  }

  if (start === 'now') void show();
  else if (start === 'view') waiting.observe(first);

  return {
    show,
    hide,
    update,
    remove() {
      hide();
      removed = true;
    },
  };
}
