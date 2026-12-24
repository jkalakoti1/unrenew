# Development

You need [Node.js](https://nodejs.org) 22 or newer. The commands are the same on Windows, macOS and Linux.

```
cd source
npm install
npm test
npm run build
```

The build writes `index.html` and `assets/` in the main folder. Those two are built files, so make changes in `source/` instead.
Commit both, because the automatic tests check that they match.

## Where things are

```
index.html, assets/      the finished site (built)
source/
  index.html             the page's words and structure
  build.mjs              makes the finished site
  src/engine/            the logic; no browser needed
    csv.js               reads CSV, OFX and QFX files
    recurring.js         finds what repeats
    match.js             pairs findings with the list
    schedule.js          charge dates, last safe day, yearly cost
    quickadd.js          reads a typed line
    dates.js, money.js   whole days and whole cents
    ics.js, letter.js    the calendar file and the cancellation message
  src/data/services.js   known services and their cancel pages
  src/app/               one file for each part of the page
  src/styles/            tokens.css has the colours, page.css the rest
  src/kit/               unchanged parts of taste-skill
  src/fonts/             the typeface and its licence
  tests/                 tests for the engine
docs/                    this documentation and its pictures
```

The engine never touches the page, so its tests run in Node without a browser. The page has one small store
([`store.js`](../source/src/app/store.js)). Every part of the page draws itself again when the list changes, and an error in one
part does not stop the others.

## Why it is one classic script

The site has to open with a double click. Browsers refuse to load JavaScript modules from a `file://` address, so
[esbuild](https://esbuild.github.io) joins everything into one ordinary script. The typeface sits inside the stylesheet for the
same reason. [PurgeCSS](https://purgecss.com) removes unused styles.

## Adding a service

Add a line to [`services.js`](../source/src/data/services.js):

```js
s('example', 'Example', /example\s?(plus|premium)/i, 'video', 'https://example.com/cancel'),
```

In order: a short id, the name shown, a pattern for the bank's description, a kind, and the cancel page. Open the cancel page
yourself before adding it. Leave it out if there is none, and the site offers a web search.

## The live site

GitHub Pages serves the main folder of the `main` branch at https://jkalakoti1.github.io/unrenew/. A push to `main` updates it.
If the address ever changes, change the canonical, `og:url` and `og:image` addresses in `source/index.html`.

## Still open

- Domain and trademark registers have not been checked for the name.
- No statement files from real banks have been tried yet.
