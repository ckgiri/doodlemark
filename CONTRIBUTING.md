# Contributing to doodlemark

`npm install`, then `npm run check` for lint, formatting, types, tests and package checks.

`npm run test:browser` tests three browsers. Run `npx playwright-core install chromium firefox webkit` once before.

- `src/strokes.ts` makes the shapes and needs no browser. `src/drawing.ts` puts them on the page, animates them and moves them. `src/index.ts` holds the public functions.
- `npm run demo` serves the demo page.

A release needs a new version in `package.json`, a section in `CHANGELOG.md`, and a tag such as `v1.0.1`. The release workflow publishes to npm.
