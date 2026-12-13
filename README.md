# Redress

Track a consumer complaint from the first ticket to the ombudsman.

[![CI](https://github.com/Kelpy2004/redress/actions/workflows/ci.yml/badge.svg)](https://github.com/Kelpy2004/redress/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/Kelpy2004/redress)](https://github.com/Kelpy2004/redress/releases)

**[Live demo](https://redress-ccta.onrender.com)** · [Project plan](docs/PLAN.md) · [Code0 activity log](docs/CODE0_LOG.md) · [Releases](https://github.com/Kelpy2004/redress/releases)

The demo runs on Render's free plan, which sleeps when idle: the first visit can take up to a minute. **Try a sample account** on the home page opens an account with six made-up cases, deleted after a day, so you can use every screen without registering.

![A case file: the next step with its last day and an Add to my calendar button, the escalation ladder on a time grid, and the contact history with reference numbers](docs/screenshots/case-file.png)

## Problem

In India, a complaint that a company won't resolve can go to a regulator: the RBI Ombudsman for banks and payment apps, the Insurance Ombudsman, the National Consumer Helpline, and then a consumer commission. Most of these levels open only after the company has had a set time to reply, and most close after a deadline. Few people know the rules, and ticket numbers and dates get lost along the way.

Redress keeps a private file for each complaint and works out when the next level opens and the last day to use it. It does not file anything for you, and it is not legal advice.

## Features

- A private list of your complaints, filtered by status and sector
- A case file for each one: company, sector, amount at stake, the outcome you want
- A timeline of every contact, with ticket numbers and promised dates
- The next escalation step for each case, with the rule behind it and a link to its source
- A prompt under the ladder for the dates only you know, such as when the problem happened
- A drafted complaint to the next authority, built from the case file and signed with your name, to copy into its portal
- The last filing day as a calendar file, with alerts a week and a day before
- A case desk that lists what needs action today: an escalation that is open, a promise the company missed, a deadline within 14 days
- A printable case file to attach to an ombudsman, Helpline or e-Jagriti complaint
- A sample account with six cases, for trying the app without registering

## Tech stack

| Layer    | Choice                                      |
| -------- | ------------------------------------------- |
| Database | MongoDB (Atlas or local) through Mongoose 9 |
| API      | Node.js 26, Express 5, Zod 4                |
| Client   | React 19, Vite 8, Motion                    |
| Tests    | Vitest 5, Supertest, Testing Library        |
| Quality  | oxlint, Prettier, knip, GitHub Actions      |

## Architecture

```
React app ──fetch /api/*──> Express API ──Mongoose──> MongoDB
             (dev: Vite proxy to :5000,     routes: Zod validation, session check
              production: same origin)      escalation/rules.js: pure date functions
```

The React client calls the API on the same origin. During development Vite proxies `/api` to Express on port 5000; in production Express serves the built client itself, so there is one process and no CORS.

A signed JWT in an HTTP-only, SameSite=Lax cookie identifies the account. Every case query filters on the case id and the signed-in user's id together, so another user's case answers 404.

Each case is one MongoDB document with its contacts embedded, because a case has tens of contacts and the case page always needs all of them. Adding a contact is a single atomic update. The escalation module in `server/src/escalation/rules.js` takes a case and a reference date and returns the ladder and the next step; it does no I/O and has its own unit tests. The case desk figures come from one aggregation over the user's cases.

The full data model and API are in [docs/PLAN.md](docs/PLAN.md#6-architecture).

## Setup

You need Node.js 22.12 or newer (development and CI use Node.js 26) and a MongoDB database: a free Atlas cluster or a local `mongod`.

```bash
git clone https://github.com/Kelpy2004/redress.git
cd redress
npm install
cp server/.env.example server/.env
```

On Windows PowerShell the last line is `Copy-Item server\.env.example server\.env`. Then fill in `server/.env`:

| Variable           | What it is                                                           |
| ------------------ | -------------------------------------------------------------------- |
| `PORT`             | API port, 5000 by default                                            |
| `MONGODB_URI`      | the database the app uses                                            |
| `MONGODB_URI_TEST` | a separate database named `redress_test`, used only by the API tests |
| `JWT_SECRET`       | a random secret; the example file has the command that generates one |

## Run

```bash
npm run dev
```

The API runs on http://localhost:5000 and the app on http://localhost:5173.

To run it the way it would run in production, as one process on port 5000:

```bash
npm run build
NODE_ENV=production npm start
```

On Windows PowerShell: `$env:NODE_ENV = 'production'; npm start`. Session cookies are marked Secure in production, so sign-in needs HTTPS there.

## Commands

Run from the repository root.

| Command          | What it does                                                  |
| ---------------- | ------------------------------------------------------------- |
| `npm run dev`    | API on :5000 and client on :5173, with Vite proxying `/api`   |
| `npm test`       | Vitest in both workspaces                                     |
| `npm run lint`   | oxlint over the whole repo                                    |
| `npm run format` | Prettier over the whole repo                                  |
| `npm run check`  | format check, lint, tests and build, the same checks CI runs  |
| `npm run knip`   | unused files, exports and dependencies (also runs in CI)      |
| `npm run build`  | builds the client into `client/dist`                          |
| `npm start`      | starts the API, which also serves `client/dist` in production |

On Windows with Smart App Control on, the system blocks knip's native parser and MongoDB's own binaries. That is why knip runs in CI and development used an Atlas database.

## Escalation rules

Each rule in `server/src/escalation/rules.js` links to its source and to the portal where the complaint is filed. The rules are short summaries of the regulations, checked against the sources below on 12 December 2026.

| Sector               | Ladder                                         | When the next level opens                                                                                    | Filing window                                                                       | Source                                                                                                                                       |
| -------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Banking and payments | Company → RBI Ombudsman                        | An unsatisfactory reply, or no reply within the longer of 30 days and the payment system's own period        | 90 days from the later of the end of the response period and the last communication | [RBI 2026 FAQ, questions 16–17](https://rbi.org.in/Scripts/FAQDisplay.aspx?Id=153)                                                           |
| Insurance            | Insurer → Insurance Ombudsman                  | An unsatisfactory decision, or one calendar month without a response to the written complaint                | One year from the decision or the end of the response period                        | [CIO FAQ, rule 14](https://www.cioins.co.in/Faqs)                                                                                            |
| Online shopping      | Grievance officer → National Consumer Helpline | 48 hours to acknowledge and one calendar month to resolve. The Helpline can also be used earlier             | The consumer commission's limit applies                                             | [E-Commerce Amendment Rules 2026](https://consumeraffairs.gov.in/public/upload/files/E%20Commerce%20Amendment%20Rules%202026_1789128659.pdf) |
| Air travel           | Airline → AirSewa                              | Dissatisfaction with the nodal officer's response, or the end of the category's timeline, which AirSewa sets | The consumer commission's limit applies                                             | [Ministry of Civil Aviation](https://civilaviation.gov.in/index.php/grivance)                                                                |
| Everything else      | Company → National Consumer Helpline           | After 30 days. This is Redress's own reminder, not a legal period                                            | The consumer commission's limit applies                                             | [National Consumer Helpline](https://consumerhelpline.gov.in/)                                                                               |

Every ladder ends at the consumer commission, filed on [e-Jagriti](https://e-jagriti.gov.in/). The ordinary limit is two years from the cause of action, and a later filing can be admitted for sufficient cause. The case form takes a separate cause-of-action date, because the first ticket can come later than the problem. [Consumer Protection Act guidance](https://consumerhelpline.gov.in/public/knowledgebasedetails/Consumer%20Protection%20Act%202019)

A promise from the company ("refund in 7 working days") does not change these periods. If the promised date passes, the case desk lists the case and the case file says the promise was missed.

## Screenshots

|                                                                                                                |                                                                                                               |
| -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| ![Landing page with a sample complaint ticket and a Try a sample account button](docs/screenshots/landing.png) | ![The case desk: three cases need action, with totals at stake and recovered](docs/screenshots/dashboard.png) |
| Landing page                                                                                                   | Case desk                                                                                                     |
| ![My cases: each case as a ticket with its ladder and next step](docs/screenshots/cases.png)                   | ![The form to open a case and log the first contact](docs/screenshots/new-case.png)                           |
| My cases                                                                                                       | Open a case                                                                                                   |
| ![A sample case climbing its ladder one contact at a time](docs/screenshots/example.png)                       | ![The printed case file on A4](docs/screenshots/print.png)                                                    |
| Sample cases, no account needed                                                                                | Print view                                                                                                    |

**Draft my escalation.** The complaint to the next authority, written from the case file with every date, reference number and missed promise, ready to copy into the portal.

![The drafted complaint to the National Consumer Helpline, with Copy text and a link to the portal](docs/screenshots/draft.png)

**The dates only you know.** When a case lacks the date the problem happened, or a bank's response period, the ladder asks for them instead of guessing.

![Under the ladder, a form asks when the problem happened and how many days the bank has to reply](docs/screenshots/missing-dates.png)

**On a phone.**

<p>
  <img src="docs/screenshots/mobile-dashboard.png" width="260" alt="The case desk on a phone: a ticket for the case that needs action first">
  <img src="docs/screenshots/mobile-case.png" width="260" alt="A case file on a phone, with the next step below the case ticket">
</p>

The companies in the screenshots are made up.

## Manual check

Run these against `npm run dev` with a fresh account before a release. They are the six workflows in the [plan](docs/PLAN.md#3-users-and-workflows).

1. **Open a case.** Register, choose **Open a case**, and enter a company, sector, amount, the outcome you want and the first ticket number. The case appears under **My cases** with its ladder.
2. **Log a contact.** On the case, choose **Log a contact** and add a **Promise made** with a promised date in the past. It appears in the evidence list marked as not kept, and the next step is recalculated.
3. **See the next step.** The case file names the next level, when it opens, the last day to file and the days left, with links to the rule and the portal.
4. **See what needs action.** The case desk lists the case with the missed promise first. A case with a deadline within 14 days is listed too.
5. **Print the case file.** Choose **Print** and save as an A4 PDF. Every reference number is there, and no contact is split across a page.
6. **Close the case.** Choose **Change status**, pick **Resolved** and enter the amount recovered. The totals on the case desk change.
7. **Try the sample account.** Signed out, choose **Try a sample account** on the home page. The case desk opens with six cases and a note saying when the account is deleted.

## How it was built

The work was planned in [docs/PLAN.md](docs/PLAN.md) and split into milestones, each with a GitHub issue. Every milestone went through a pull request with CI before it was merged and tagged.

| Release                                                            | Milestone                                                       | Pull requests                                                                                                                                                 |
| ------------------------------------------------------------------ | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [v0.1.0](https://github.com/Kelpy2004/redress/releases/tag/v0.1.0) | Tooling, API skeleton, client and CI                            | [#1](https://github.com/Kelpy2004/redress/pull/1)                                                                                                             |
| [v0.2.0](https://github.com/Kelpy2004/redress/releases/tag/v0.2.0) | Accounts and session authentication                             | [#8](https://github.com/Kelpy2004/redress/pull/8)                                                                                                             |
| [v0.3.0](https://github.com/Kelpy2004/redress/releases/tag/v0.3.0) | Cases and their contact history                                 | [#9](https://github.com/Kelpy2004/redress/pull/9)                                                                                                             |
| [v0.4.0](https://github.com/Kelpy2004/redress/releases/tag/v0.4.0) | Escalation engine                                               | [#10](https://github.com/Kelpy2004/redress/pull/10)                                                                                                           |
| [v0.5.0](https://github.com/Kelpy2004/redress/releases/tag/v0.5.0) | Client built around the escalation ladder                       | [#11](https://github.com/Kelpy2004/redress/pull/11)                                                                                                           |
| [v0.6.0](https://github.com/Kelpy2004/redress/releases/tag/v0.6.0) | Motion, a ladder fix, the dashboard and the printable case file | [#12](https://github.com/Kelpy2004/redress/pull/12), [#13](https://github.com/Kelpy2004/redress/pull/13), [#14](https://github.com/Kelpy2004/redress/pull/14) |
| [v1.0.0](https://github.com/Kelpy2004/redress/releases/tag/v1.0.0) | README, screenshots and the Code0 log                           | [#17](https://github.com/Kelpy2004/redress/pull/17)                                                                                                           |
| [v1.0.1](https://github.com/Kelpy2004/redress/releases/tag/v1.0.1) | Plain messages for a bad request body and missing fields        | [#19](https://github.com/Kelpy2004/redress/pull/19)                                                                                                           |
| [v1.1.0](https://github.com/Kelpy2004/redress/releases/tag/v1.1.0) | Sample account, missing dates, calendar file and finishing work | [#20](https://github.com/Kelpy2004/redress/pull/20) to [#24](https://github.com/Kelpy2004/redress/pull/24)                                                    |
| [v1.1.1](https://github.com/Kelpy2004/redress/releases/tag/v1.1.1) | Phone seal fix, shorter code comments, a steadier test          | [#26](https://github.com/Kelpy2004/redress/pull/26) to [#28](https://github.com/Kelpy2004/redress/pull/28)                                                    |

## AI development experience

Part of this project was built with Code0, which runs a coding agent inside VS Code with a code graph of the repo. That agent reads `AGENTS.md`, so it follows the same rules as everyone else working here. Another AI coding assistant helped with setup, implementation and tests. In both cases each result was checked by running the tests, reading the code it pointed to, or trying the app in a browser.

The four Code0 sessions, with prompts, what was kept and what was checked, are in the [Code0 activity log](docs/CODE0_LOG.md):

1. **Understanding the application.** Traced how the home page's database status travels from React through the Vite proxy to Express and Mongoose. The trace showed the health check reads Mongoose's cached connection state and never pings the database. Checked against `server/src/db.js`; no code changed. [Screenshot](docs/screenshots/code0-1-understanding.jpg)
2. **API design review.** Before the cases API existed, asked what should happen when one user requests another user's complaint. The answer: query by case id and user id together, answer 404 rather than 403, and take the user id only from the signed session. The API follows that, and a test with two real accounts checks it on reads, updates, deletes and contacts. [Screenshot](docs/screenshots/code0-2-ownership.jpg)
3. **Debugging.** With the API down, the home page showed a raw JSON parse error and no landing page. Code0 found two causes, wrote a failing client test first, then fixed both. Checked in the browser before and after. [Before the fix](docs/screenshots/code0-3-debugging-before.webp), [prompt](docs/screenshots/code0-3-debugging-prompt.jpg), [result](docs/screenshots/code0-3-debugging-result.jpg)
4. **Testing.** Table-driven tests for the escalation dates: response periods, last filing days, 31 January, 29 February, and which action wins when several apply. The expected dates were worked out by hand and matched. The session hit a usage limit partway, so the agent behind Code0 was switched; the new one failed to start once on a sandbox timeout, then ran the suite and all 30 escalation tests passed. [Prompt](docs/screenshots/code0-4-testing.jpg), [Test Writer's draft](docs/screenshots/code0-4-test-writer.webp), [agent switch](docs/screenshots/code0-4-codex-switch.jpg)

## Known limitations

- India only, with amounts in rupees.
- The rules are simplified summaries of regulations that can change. Check the current rule, your eligibility and the deadline with the linked source before you file.
- Dates are calendar estimates in UTC from the contacts you enter. The banking rule covers new complaints under the RBI's July 2026 scheme.
- Some dates need a fact only you have: the payment system's response period for a bank complaint, and the cause-of-action date for the consumer commission. Until you add them, Redress asks for them under the ladder instead of guessing. AirSewa's timeline depends on the complaint category, so Redress links to AirSewa rather than computing it.
- Redress sends no emails or notifications. The case page can put the last filing day in your own calendar instead.
- No documents. Keep receipts and emails yourself; the case file records their reference numbers.
- The live demo is on a free plan that sleeps after about 15 minutes without visitors, so the first request after that is slow.
