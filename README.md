# doodlemark: hand-drawn underlines, circles and arrows for web pages

Draws circles, underlines, arrows and short notes on any element of a web page, as if with a pen.

[![npm](https://img.shields.io/npm/v/doodlemark)](https://www.npmjs.com/package/doodlemark) [![CI](https://github.com/ckgiri/doodlemark/actions/workflows/ci.yml/badge.svg)](https://github.com/ckgiri/doodlemark/actions/workflows/ci.yml) [![license](https://img.shields.io/npm/l/doodlemark)](LICENSE)

**[See the demo](https://ckgiri.github.io/doodlemark/)**

![A heading with a red underline, a yellow highlight, and a blue note with an arrow that points at a button](https://raw.githubusercontent.com/ckgiri/doodlemark/main/docs/doodles.png)

- **Arrows and notes.** An arrow can join two elements, or a short note can point at one.
- **Seven marks.** Underline, circle, box, highlight, strike, cross and brackets.
- **Draws itself.** Each mark is animated when it scrolls into view.
- **Stays in place.** Marks follow their element when the text, the window or the page changes.
- **Small.** About 5.1 kB compressed, with no dependencies and with types.

## Install

```sh
npm install doodlemark
```

## Use

```js
import { arrow, mark, note } from 'doodlemark';

mark(document.querySelector('h1 em'), 'circle');
note(document.querySelector('#buy'), 'Free for 30 days');
arrow(document.querySelector('#step1'), document.querySelector('#step2'));
```

Or write it in the HTML:

```html
<b data-doodle="highlight" data-doodle-color="#b9f6ca">Important</b>
<button data-doodle-note="Start here" data-doodle-side="bottom">Sign up</button>
```

```js
import { markAll } from 'doodlemark';

markAll();
```

## Functions

| Function                       | What it does                                                                                          |
| ------------------------------ | ----------------------------------------------------------------------------------------------------- |
| `mark(element, type, options)` | Draws a mark. The type is `underline`, `circle`, `box`, `highlight`, `strike`, `cross` or `brackets`. |
| `arrow(from, to, options)`     | Draws an arrow from one element to another.                                                           |
| `note(element, text, options)` | Writes a note next to an element, with an arrow that points at it.                                    |
| `markAll(root, options)`       | Draws all elements with `data-doodle` or `data-doodle-note`. Gives a function that removes them.      |
| `showInOrder(doodles)`         | Draws one after the other. Create them with `start: 'manual'`.                                        |

`mark`, `arrow` and `note` give an object with these functions:

- `show()` draws it, and gives a promise that ends when the drawing is complete.
- `hide()` clears it. `show()` draws it again.
- `remove()` takes it off the page for good. Call it when a component goes away.
- `update()` measures the page again. This is rarely needed.

## Options

| Option     | For             | Default                          | Meaning                                                                               |
| ---------- | --------------- | -------------------------------- | ------------------------------------------------------------------------------------- |
| `color`    | all             | red, or yellow for a highlight   | Any CSS color, also `var(--name)`.                                                    |
| `width`    | all             | `2.5`, or the height of the text | Thickness of the pen in pixels.                                                       |
| `duration` | all             | `800`                            | Milliseconds for the drawing. `0` shows it at once.                                   |
| `delay`    | all             | `0`                              | Milliseconds to wait before it starts.                                                |
| `start`    | all             | `'view'`                         | `'view'` waits until the element is on the screen. Or `'now'`, or `'manual'`.         |
| `seed`     | all             | random                           | Any number. The same number always gives the same shape.                              |
| `gap`      | all             | `2` to `8`                       | Space between the element and the drawing in pixels.                                  |
| `bend`     | `arrow`, `note` | `0.4`                            | How much the arrow bends. `0` is straight, and a negative number bends the other way. |
| `side`     | `note`          | `'right'`                        | Side for the note. Another side is used when there is no space.                       |
| `distance` | `note`          | `50`                             | Space for the arrow in pixels.                                                        |

## Handwriting font

Notes use a handwriting font of the device, so they look different on each system. Set your own in CSS:

```css
:root {
  --doodlemark-font: 24px/1.2 'Caveat', cursive;
  --doodlemark-width: 240px;
}
```

## Good to know

- Screen readers read the notes and skip the lines. Do not use a mark as the only sign that something is important.
- People who ask their device for less motion see the finished drawing at once.
- It adds one `<span>` after the element. CSS rules such as `:last-child` can notice it.
- A parent with `overflow: hidden` cuts off the parts that go over its edge.
- Marks do not block clicks.
- It works with a strict Content Security Policy.
- Elements inside a shadow root work, but some changes there need a call to `update()`.

## Compared with rough-notation

[rough-notation](https://github.com/rough-stuff/rough-notation) is the well-known library for this. It has the same seven kinds of marks. It has no arrows and no notes, which people [have asked for since 2020](https://github.com/rough-stuff/rough-notation/issues/40), and its last release on npm is from October 2020. Its lines look rougher, with more than one stroke for each mark, so it is a good choice if you want that look.

## Tested

22 browser tests run in Chromium, Firefox and WebKit, on a page with a strict Content Security Policy. Another 8 tests check the shapes. It has not been tested on real phones, with real screen readers, or on pages with right-to-left or vertical text.

## License

[MIT](LICENSE)
