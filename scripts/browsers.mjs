// Tests drawings in Chromium, Firefox and WebKit, on a page with a strict Content Security Policy.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { chromium, firefox, webkit } from 'playwright-core';

const PAGE = `<!doctype html><html lang="en"><link rel="stylesheet" href="/page.css"><title>Test</title>
<h1 id="title">Short title</h1><p>Some <b id="word">marked</b> text</p><p id="narrow">A <i id="long">text that needs more than one line</i></p>
<div id="row"><button id="save">Save</button><button id="other">Other</button></div><p><span id="gone">Gone</span></p>
<div id="scroller"><p id="top"><b>Top</b></p><p id="deep">Deep</p><p id="end">End</p></div>
<div id="big"><b id="scaled">Scaled</b></div><p id="edge"><b id="right">Right</b></p>
<div id="data"><b data-doodle="circle" data-doodle-color="rgb(0, 0, 255)" id="d1">One</b> <b data-doodle id="d2">Two</b><b data-doodle-note="Read this" data-doodle-side="bottom" id="d3">Three</b></div>
<div id="space"></div><p id="far"><b>Far away</b></p></html>`;
const CSS = `body { margin: 40px; font: 16px/24px Arial; } p { margin: 20px 0; } svg { max-width: 100%; display: none; width: 9px; }
path { fill: red; stroke: lime; } span { display: inline-block; position: relative; padding: 9px; } .down { padding-top: 90px; }
#narrow { width: 130px; } #row { display: flex; gap: 300px; } button { width: 80px; height: 30px; }
#scroller { height: 80px; overflow: auto; } #deep { margin: 200px 0; } #big { transform: scale(2); transform-origin: 0 0; margin-bottom: 60px; }
#edge { text-align: right; margin-right: -40px; } #space { height: 2000px; }`;

const server = createServer(async ({ url }, response) => {
  response.setHeader('Content-Security-Policy', "default-src 'self'");
  if (url === '/page.css') response.setHeader('Content-Type', 'text/css').end(CSS);
  else if (/^\/\w+\.js$/.test(url))
    response
      .setHeader('Content-Type', 'text/javascript')
      .end(await readFile(new URL(`../dist${url}`, import.meta.url)));
  else response.setHeader('Content-Type', 'text/html').end(url === '/' ? PAGE : '');
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const address = `http://127.0.0.1:${server.address().port}/`;

const same = (a, b) => assert.deepEqual(a, b);

const draw = (page, call, ...rest) =>
  page.evaluate(
    async ([name, values]) => {
      const { lib } = window;
      const parts = values.map((one) => (/^#/.test(one) ? document.querySelector(one) : one));
      const last = typeof parts.at(-1) === 'object' && !(parts.at(-1) instanceof Element) ? parts.pop() : {};
      window.doodle = lib[name](...parts, { duration: 0, seed: 5, start: 'now', ...last });
      await new Promise(requestAnimationFrame);
    },
    [call, rest],
  );
/** The box of the drawn lines, and of an element, in pixels of the window. */
const box = (page, key = '[data-doodlemark] path', all = true) =>
  page.evaluate(
    ([name, many]) => {
      const found = [...document.querySelectorAll(name)].slice(0, many ? undefined : 1);
      const areas = found.map((one) => one.getBoundingClientRect());
      return {
        left: Math.min(...areas.map((one) => one.left)),
        right: Math.max(...areas.map((one) => one.right)),
        top: Math.min(...areas.map((one) => one.top)),
        bottom: Math.max(...areas.map((one) => one.bottom)),
        count: areas.length,
      };
    },
    [key, all],
  );
const near = (a, b, far, name = '') => assert.ok(Math.abs(a - b) <= far, `${name} ${a} is not near ${b}`);
const settle = (page) => page.evaluate(() => new Promise((done) => setTimeout(done, 120)));
const surrounds = async (page, key, far = 24) => {
  const [mark, element] = [await box(page), await box(page, key)];
  for (const side of ['left', 'top']) {
    assert.ok(mark[side] < element[side], side);
    near(mark[side], element[side], far, side);
  }
  for (const side of ['right', 'bottom']) {
    assert.ok(mark[side] > element[side], side);
    near(mark[side], element[side], far, side);
  }
};

const tests = {
  async 'a circle goes around a word, and page styles do not change it'(page) {
    await draw(page, 'mark', '#word', 'circle');
    await surrounds(page, '#word');
    const look = await page.evaluate(() => {
      const path = getComputedStyle(document.querySelector('[data-doodlemark] path'));
      return [path.fill, path.stroke, path.strokeWidth, getComputedStyle(document.querySelector('svg')).display];
    });
    same(look, ['none', 'rgb(224, 62, 62)', '2.5px', 'block']);
  },
  async 'a mark on a heading is as wide as its text'(page) {
    await draw(page, 'mark', '#title', 'underline');
    const mark = await box(page);
    assert.ok(mark.right < 400, `${mark.right}`);
    near(mark.left, 40, 6);
  },
  async 'every line of a long text gets its own underline'(page) {
    await draw(page, 'mark', '#long', 'underline');
    assert.ok((await box(page)).count >= 3);
    await page.evaluate(() => (document.querySelector('#narrow').style.width = '600px'));
    await settle(page);
    same((await box(page)).count, 1);
  },
  async 'all kinds of marks draw something'(page) {
    for (const kind of ['underline', 'circle', 'box', 'highlight', 'strike', 'cross', 'brackets']) {
      await draw(page, 'mark', '#save', kind);
      const { count, left, right } = await box(page);
      assert.ok(count >= 1 && right - left > 20, kind);
      await page.evaluate(() => window.doodle.remove());
      same((await box(page, '[data-doodlemark]')).count, 0);
    }
  },
  async 'it follows the element when the page changes'(page) {
    await draw(page, 'mark', '#word', 'box');
    await page.evaluate(() => document.body.classList.add('down'));
    await settle(page);
    await surrounds(page, '#word');
    await page.setViewportSize({ width: 500, height: 600 });
    await settle(page);
    await surrounds(page, '#word');
    await page.evaluate(() => scrollTo(0, 60));
    await settle(page);
    await surrounds(page, '#word');
  },
  async 'it follows the element in a scrolling box'(page) {
    await draw(page, 'mark', '#top', 'circle');
    await page.evaluate(() => (document.querySelector('#scroller').scrollTop = 30));
    await settle(page);
    await surrounds(page, '#top b');
  },
  async 'it fits an element that is scaled'(page) {
    await draw(page, 'mark', '#scaled', 'box');
    await surrounds(page, '#scaled', 40);
  },
  async 'it does not make the page wider or longer'(page) {
    const size = () =>
      page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight]);
    const before = await size();
    await draw(page, 'mark', '#right', 'circle');
    await draw(page, 'mark', '#far', 'circle');
    await settle(page);
    same(await size(), before);
  },
  async 'an arrow goes from one element to another'(page) {
    await draw(page, 'arrow', '#save', '#other');
    const [line, from, to] = [await box(page), await box(page, '#save'), await box(page, '#other')];
    near(line.left, from.right, 14, 'start');
    near(line.right, to.left, 14, 'end');
    same(line.count, 2);
  },
  async 'an arrow works between an element and one inside another box'(page) {
    await draw(page, 'arrow', '#title', '#save');
    const [line, to] = [await box(page), await box(page, '#save')];
    near(line.bottom, to.top, 16, 'tip');
  },
  async 'a note is plain text next to the element'(page) {
    await draw(page, 'note', '#save', 'Click <b>here</b>');
    const [label, element] = [await box(page, '[data-doodlemark] > span'), await box(page, '#save')];
    same(await page.locator('[data-doodlemark] > span').textContent(), 'Click <b>here</b>');
    near(label.left, element.right + 58, 2);
    const line = await box(page);
    near(line.left, element.right, 14);
    assert.ok(line.right > label.left - 14 && line.right < label.right);
  },
  async 'a note moves to another side when there is no space'(page) {
    await draw(page, 'note', '#right', 'No space on the right');
    const [label, element] = [await box(page, '[data-doodlemark] > span'), await box(page, '#right')];
    assert.ok(label.right < element.left);
    await page.evaluate(() => window.doodle.remove());
    await page.setViewportSize({ width: 320, height: 600 });
    await draw(page, 'note', '#word', 'A long note that fits on no side of this word');
    const small = await box(page, '[data-doodlemark] > span');
    assert.ok(small.left >= 0 && small.right <= 320, JSON.stringify(small));
  },
  async 'it starts when the element scrolls into view'(page) {
    await draw(page, 'mark', '#far', 'circle', { start: 'view' });
    await settle(page);
    same((await box(page)).count, 0);
    await page.evaluate(() => document.querySelector('#far').scrollIntoView());
    await page.waitForSelector('[data-doodlemark] path', { state: 'attached' });
    await surrounds(page, '#far b', 30);
  },
  async 'the promise ends after the animation, and hide stops it'(page) {
    const times = await page.evaluate(async () => {
      const word = document.querySelector('#word');
      const one = window.lib.mark(word, 'box', { start: 'manual', duration: 300 });
      const began = performance.now();
      const drawing = one.show();
      const running = document.getAnimations().length;
      await drawing;
      const full = performance.now() - began;
      one.hide();
      const again = one.show();
      one.hide();
      await again;
      return { running, full, both: performance.now() - began, left: document.getAnimations().length };
    });
    same([times.running, times.left], [4, 0]);
    assert.ok(times.full >= 280 && times.full < 1500, `${times.full}`);
    assert.ok(times.both - times.full < 200);
  },
  async 'nothing shows before the pen starts'(page) {
    const empty = await page.evaluate(async () => {
      const one = window.lib.mark(document.querySelector('#word'), 'underline', { start: 'now', delay: 5000 });
      await new Promise((done) => setTimeout(done, 100));
      const path = document.querySelector('[data-doodlemark] path');
      const { strokeDasharray, strokeDashoffset } = getComputedStyle(path);
      const [dash] = strokeDasharray.split(/[ ,]+/).map(parseFloat);
      one.remove();
      return parseFloat(strokeDashoffset) > dash;
    });
    same(empty, true);
  },
  async 'people who ask for less motion get no animation'(page) {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await draw(page, 'mark', '#word', 'box', { duration: 5000 });
    same(await page.evaluate(() => document.getAnimations().length), 0);
    same((await box(page)).count, 4);
  },
  async 'it leaves with its element and comes back'(page) {
    await draw(page, 'mark', '#gone', 'circle');
    await page.evaluate(() => {
      window.gone = document.querySelector('#gone');
      window.gone.remove();
    });
    await settle(page);
    same((await box(page, '[data-doodlemark]')).count, 0);
    await page.evaluate(() => document.querySelector('#title').after(window.gone));
    await settle(page);
    await surrounds(page, '#gone', 30);
  },
  async 'a hidden element shows its mark later'(page) {
    await page.evaluate(() => (document.querySelector('#word').hidden = true));
    await draw(page, 'mark', '#word', 'box');
    same((await box(page)).count, 0);
    await page.evaluate(() => (document.querySelector('#word').hidden = false));
    await settle(page);
    await surrounds(page, '#word');
  },
  async 'it follows text that changes, and rests when nothing changes'(page) {
    await draw(page, 'mark', '#word', 'box');
    await draw(page, 'note', '#word', 'Note', { side: 'bottom' });
    await page.evaluate(() => window.doodle.remove());
    await page.evaluate(() => (document.querySelector('#word').firstChild.data = 'a much longer text'));
    await settle(page);
    await surrounds(page, '#word');
    await draw(page, 'note', '#save', 'Note');
    await settle(page);
    const frames = await page.evaluate(async () => {
      let count = 0;
      const real = window.requestAnimationFrame;
      window.requestAnimationFrame = (run) => {
        count++;
        return real(run);
      };
      await new Promise((done) => setTimeout(done, 200));
      return count;
    });
    same(frames, 0);
  },
  async 'attributes in the HTML work'(page) {
    const count = await page.evaluate(async () => {
      window.stop = window.lib.markAll(document, { duration: 0, start: 'now' });
      return document.querySelectorAll('[data-doodlemark]').length;
    });
    same(count, 3);
    const color = await page.evaluate(() => getComputedStyle(document.querySelector('#d1 + span path')).stroke);
    same(color, 'rgb(0, 0, 255)');
    same(await page.locator('#d3 + span > span').textContent(), 'Read this');
    await page.evaluate(() => window.stop());
    same((await box(page, '[data-doodlemark]')).count, 0);
  },
  async 'drawings can follow each other'(page) {
    const order = await page.evaluate(async () => {
      const { mark, showInOrder } = window.lib;
      const seen = [];
      const make = (key) => {
        const one = mark(document.querySelector(key), 'underline', { start: 'manual', duration: 60 });
        return { ...one, show: () => one.show().then(() => void seen.push(key)) };
      };
      await showInOrder([make('#title'), make('#word')]);
      return seen;
    });
    same(order, ['#title', '#word']);
  },
  async 'mistakes give a clear error'(page) {
    const errors = await page.evaluate(() => {
      const catchIt = (run) => {
        try {
          run();
        } catch (error) {
          return error.message;
        }
      };
      const { mark, arrow } = window.lib;
      const word = document.querySelector('#word');
      return [catchIt(() => mark(null)), catchIt(() => mark(word, 'star')), catchIt(() => arrow(word, null))];
    });
    same(errors[0], 'doodlemark: the first value is not an element of the page');
    assert.match(errors[1], /^doodlemark: "star" is not a mark/);
    same(errors[2], 'doodlemark: the second value is not an element of the page');
  },
};

// Names can limit the run, for example: node scripts/browsers.mjs webkit
const names = process.argv.slice(2);
const browsers = [chromium, firefox, webkit].filter((type) => names.length === 0 || names.includes(type.name()));
let failed = 0;
await Promise.all(
  browsers.map(async (type) => {
    const browser = await type.launch();
    for (const [name, run] of Object.entries(tests)) {
      const page = await browser.newPage();
      page.setDefaultTimeout(5000);
      const problems = [];
      page.on('pageerror', (error) => problems.push(error.message));
      page.on(
        'console',
        (message) => message.type() === 'error' && !message.text().includes('404') && problems.push(message.text()),
      );
      try {
        await page.goto(address);
        await page.evaluate(async () => void (window.lib = await import('/index.js')));
        await run(page);
        same(problems, []);
        console.log(`✔ ${type.name()}: ${name}`);
      } catch (error) {
        failed++;
        console.log(`✖ ${type.name()}: ${name}\n${error.message}`);
      }
      await page.close();
    }
    await browser.close();
  }),
);
server.close();
server.closeAllConnections();
if (failed > 0) process.exitCode = 1;
