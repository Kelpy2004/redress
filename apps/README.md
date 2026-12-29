# The global version

`web/` is the app and the public guide pages. `api/` stores the encrypted cases and serves the built app from the same address. The live site doesn't use either of them yet.

## Try it

You need Node 26. The database runs inside Node, so there's nothing else to install.

```
npm ci
npm run build -w @redress/web
npm run try -w @redress/web
```

Then open http://localhost:5100. The database stays in `web/.try`. A second browser, or a private window, counts as a second device.

## How the web app works

The pages are built once, as plain files. The rule packs are read at build time and sent along with the page, so every date is worked out in the browser.

Cases never leave the device unencrypted. `src/desk.ts` keeps every case on the device in step with the server and with the person's other devices, and it's tested against the real API without a browser. The keys are in IndexedDB, and the browser won't let any script copy them out.

After the build, `scripts/finish.ts` does three things:

- It gives each page a content policy that lists its own scripts by hash. A script from anywhere else doesn't run, and the page can't load or fetch anything from another site.
- It writes the service worker with the list of files, so the app opens without a connection. A new version waits until every tab is closed.
- It compresses the files, which takes the whole app from about 6 MB to 1.5 MB.

Only one tab writes at a time. A second tab waits, and takes over when the first one closes.

## The API

Every request is signed by the device that sends it, so there are no passwords, sessions or cookies. A signature covers the address, the path, the body and the time. PostgreSQL then checks access again with row-level security, so a query that forgets its filter still returns nothing from someone else's case.

To run it on a real database, load `api/schema.sql`, copy `api/.env.example` to `api/.env` and fill it in, then run `npm start -w @redress/api`.

There's no limit yet on how many cases or devices someone can create. It needs one before it goes on the internet.

## Tests

| Command                                | What it does                                                                                |
| -------------------------------------- | ------------------------------------------------------------------------------------------- |
| `npm test -w @redress/api`             | the API, against PostgreSQL inside Node, or a real one if `DATABASE_URL_TEST` is set        |
| `npm test -w @redress/web`             | dates, wording, and several devices syncing through the real API                            |
| `npm run test:browser -w @redress/web` | whole journeys in Chrome, after a build. It uses the Chrome that's already on your computer |

`DATABASE_URL_TEST` has to point at a database you can lose. The tests wipe it.
