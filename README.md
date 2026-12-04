# Lane One

A beginner's training log. Pick a goal and how many days a week you can train, and Lane One builds a weekly plan, explains each exercise, logs how each session felt, and adjusts the difficulty week to week. Data is saved in your browser.

Try it at https://lane-one-yiming.netlify.app.

Built with TypeScript and [Vite](https://vite.dev); tests use [Vitest](https://vitest.dev). Made as a student project, with most of the code written by Claude Code.

## Setup

Install [Node.js](https://nodejs.org) (LTS), then in this folder:

```bash
npm install
```

## Run locally

```bash
npm run dev
```

Then open http://localhost:5173.

## Test

```bash
npm test
```

## Build

```bash
npm run build
```

This type-checks the code and writes the finished site to `dist/`. The `dist/` folder is a plain static site, so any static host can serve it.

## Deploy your own copy

`npm run deploy` runs the tests, builds the app, and publishes `dist/` to [Netlify](https://www.netlify.com). If any test fails, it stops and nothing is published. The first time, sign in and create or link your own site:

```bash
npx netlify-cli login
npx netlify-cli link
```

The Netlify tool runs through `npx` rather than being installed in the project, because it breaks when it finds this project's TypeScript 7.

## License

Lane One is dedicated to the public domain under [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (see [LICENSE](LICENSE)). You may copy, change, and build on it for any purpose, without asking and without credit. Improvements and new ideas are welcome.

This covers the project's own code, styles, and icons. It does not cover things that belong to others: the athletes' quotes in `src/quotes.ts` are their words, and exercise videos are linked from YouTube and belong to their creators.
