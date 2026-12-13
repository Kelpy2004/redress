# Redress

Track a consumer complaint from the first ticket all the way to the ombudsman.

[![CI](https://github.com/Kelpy2004/redress/actions/workflows/ci.yml/badge.svg)](https://github.com/Kelpy2004/redress/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/Kelpy2004/redress)](https://github.com/Kelpy2004/redress/releases)

[Live demo](https://redress-ccta.onrender.com) | [Project plan](docs/PLAN.md) | [Code0 activity log](docs/CODE0_LOG.md) | [Releases](https://github.com/Kelpy2004/redress/releases)

The demo is on Render's free plan, so it sleeps when nobody is using it and the first visit can take up to a minute. If you don't want to register, click **Try a sample account** on the home page. It opens an account with six made-up cases, and the account is deleted after a day.

![A case file: the next step with its last day and an Add to my calendar button, the escalation ladder on a time grid, and the contact history with reference numbers](docs/screenshots/case-file.png)

## The problem

In India, if a company won't sort out your complaint, you can take it to a regulator. For banks and payment apps that's the RBI Ombudsman. There's also the Insurance Ombudsman and the National Consumer Helpline, and after those a consumer commission. Most of these only open once the company has had a set time to reply, and most have a last date after which you can't file. Very few people know these rules, and ticket numbers and dates get lost along the way.

Redress keeps a private file for each complaint and works out when the next level opens and the last day to use it. It doesn't file anything for you, and it isn't legal advice.

## Features

- A private list of your complaints that you can filter by status and sector
- A case file for each complaint with the company, sector, amount at stake and the outcome you want
- A timeline of every contact with the company, with ticket numbers and promised dates
- The next escalation step for each case, with the rule behind it and a link to its source
- A prompt under the ladder for dates only you know, like when the problem happened
- A drafted complaint to the next authority, made from the case file and signed with your name, ready to paste into their portal
- The last filing day as a calendar file, with alerts a week before and a day before
- A case desk that shows what needs action today - an open escalation, a promise the company missed, or a deadline in the next 14 days
- A printable case file to attach to an ombudsman, Helpline or e-Jagriti complaint
- A sample account with six cases, so you can try everything without registering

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
React app --fetch /api/*--> Express API --Mongoose--> MongoDB
            (dev: Vite proxy to :5000,   routes: Zod validation, session check
             production: same origin)    escalation/rules.js: pure date functions
```

The React client calls the API on the same origin. In development, Vite proxies `/api` to Express on port 5000. In production, Express serves the built client itself, so it's one process and there's no CORS to deal with.

A signed JWT in an HTTP-only, SameSite=Lax cookie tells the API who's signed in. Every case query filters on both the case id and the signed-in user's id, so asking for someone else's case gets a 404.

Each case is one MongoDB document with its contacts stored inside it. I went with this because a case only has tens of contacts and the case page always needs all of them. Adding a contact is one atomic update.

The deadline logic lives in `server/src/escalation/rules.js`. It takes a case and a date and gives back the ladder and the next step. It doesn't touch the database, so it has its own unit tests. The numbers on the case desk come from one aggregation over the user's cases.

The full data model and API are in [docs/PLAN.md](docs/PLAN.md#6-architecture).

## Setup

You need Node.js 22.12 or newer (I used Node.js 26 for development and CI) and a MongoDB database. A free Atlas cluster works, or a local `mongod`.

```bash
git clone https://github.com/Kelpy2004/redress.git
cd redress
npm install
cp server/.env.example server/.env
```

On Windows PowerShell, the last line is `Copy-Item server\.env.example server\.env`. Then fill in `server/.env`:

| Variable           | What it is                                                           |
| ------------------ | -------------------------------------------------------------------- |
| `PORT`             | API port, 5000 by default                                            |
| `MONGODB_URI`      | the database the app uses                                            |
| `MONGODB_URI_TEST` | a separate database named `redress_test`, only used by the API tests |
| `JWT_SECRET`       | a random secret. The example file has a command that makes one       |

## Run

```bash
npm run dev
```

This starts the API on http://localhost:5000 and the app on http://localhost:5173.

To run it the way it runs in production, as one process on port 5000:

```bash
npm run build
NODE_ENV=production npm start
```

On Windows PowerShell that's `$env:NODE_ENV = 'production'; npm start`. In production the session cookie is marked Secure, so sign-in only works over HTTPS.

## Commands

Run these from the repository root.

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

On Windows with Smart App Control turned on, Windows blocks knip's native parser and MongoDB's own binaries. That's why knip runs in CI and I used an Atlas database for development.

## Escalation rules

Each rule in `server/src/escalation/rules.js` links to its source and to the portal where you file the complaint. The rules are short summaries of the regulations. I checked them against the sources below on 12 December 2026.

| Sector               | Ladder                                             | When the next level opens                                                                              | Filing window                                                                       | Source                                                                                                                                       |
| -------------------- | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Banking and payments | Company, then RBI Ombudsman                        | An unsatisfactory reply, or no reply within the longer of 30 days and the payment system's own period  | 90 days from the later of the end of the response period and the last communication | [RBI 2026 FAQ, questions 16 and 17](https://rbi.org.in/Scripts/FAQDisplay.aspx?Id=153)                                                       |
| Insurance            | Insurer, then Insurance Ombudsman                  | An unsatisfactory decision, or one calendar month without a response to the written complaint          | One year from the decision or the end of the response period                        | [CIO FAQ, rule 14](https://www.cioins.co.in/Faqs)                                                                                            |
| Online shopping      | Grievance officer, then National Consumer Helpline | 48 hours to acknowledge and one calendar month to resolve. You can also go to the Helpline earlier     | The consumer commission's limit applies                                             | [E-Commerce Amendment Rules 2026](https://consumeraffairs.gov.in/public/upload/files/E%20Commerce%20Amendment%20Rules%202026_1789128659.pdf) |
| Air travel           | Airline, then AirSewa                              | Not happy with the nodal officer's response, or the end of the category's timeline, which AirSewa sets | The consumer commission's limit applies                                             | [Ministry of Civil Aviation](https://civilaviation.gov.in/index.php/grivance)                                                                |
| Everything else      | Company, then National Consumer Helpline           | After 30 days. This is a reminder Redress sets, not a legal period                                     | The consumer commission's limit applies                                             | [National Consumer Helpline](https://consumerhelpline.gov.in/)                                                                               |

Every ladder ends at the consumer commission, which you file on [e-Jagriti](https://e-jagriti.gov.in/). The normal limit is two years from the cause of action, and a late filing can still be admitted if there's sufficient cause. The case form has a separate cause-of-action date because the first ticket is often later than the actual problem. [Consumer Protection Act guidance](https://consumerhelpline.gov.in/public/knowledgebasedetails/Consumer%20Protection%20Act%202019)

A promise from the company, like "refund in 7 working days", doesn't change any of these periods. If the promised date passes, the case shows up on the case desk and the case file says the promise was missed.

## Screenshots

|                                                                                                                |                                                                                                               |
| -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| ![Landing page with a sample complaint ticket and a Try a sample account button](docs/screenshots/landing.png) | ![The case desk: three cases need action, with totals at stake and recovered](docs/screenshots/dashboard.png) |
| Landing page                                                                                                   | Case desk                                                                                                     |
| ![My cases: each case as a ticket with its ladder and next step](docs/screenshots/cases.png)                   | ![The form to open a case and log the first contact](docs/screenshots/new-case.png)                           |
| My cases                                                                                                       | Open a case                                                                                                   |
| ![A sample case climbing its ladder one contact at a time](docs/screenshots/example.png)                       | ![The printed case file on A4](docs/screenshots/print.png)                                                    |
| Sample cases, no account needed                                                                                | Print view                                                                                                    |

**Draft my escalation** writes the complaint to the next authority from the case file, with every date, reference number and missed promise in it. You copy it into the portal.

![The drafted complaint to the National Consumer Helpline, with Copy text and a link to the portal](docs/screenshots/draft.png)

If a case is missing the date the problem happened or the bank's response period, the ladder can't work out its dates, so it asks you for them.

![Under the ladder, a form asks when the problem happened and how many days the bank has to reply](docs/screenshots/missing-dates.png)

On a phone:

<p>
  <img src="docs/screenshots/mobile-dashboard.png" width="260" alt="The case desk on a phone: a ticket for the case that needs action first">
  <img src="docs/screenshots/mobile-case.png" width="260" alt="A case file on a phone, with the next step below the case ticket">
</p>

The companies in the screenshots are made up.

## Manual check

Run these against `npm run dev` with a fresh account before a release. The first six are the workflows from the [plan](docs/PLAN.md#3-users-and-workflows).

1. Register, click **Open a case**, and fill in a company, sector, amount, the outcome you want and the first ticket number. The case shows up under **My cases** with its ladder.
2. On the case, click **Log a contact** and add a **Promise made** with a promised date in the past. It shows up in the evidence list marked as not kept, and the next step is worked out again.
3. The case file names the next level, when it opens, the last day to file and the days left, with links to the rule and the portal.
4. The case desk lists the case with the missed promise first. A case with a deadline in the next 14 days is listed too.
5. Click **Print** and save it as an A4 PDF. Every reference number is there, and no contact is split across two pages.
6. Click **Change status**, pick **Resolved** and enter the amount you got back. The totals on the case desk change.
7. Sign out and click **Try a sample account** on the home page. The case desk opens with six cases and a note saying when the account will be deleted.

## How it was built

I planned the work in [docs/PLAN.md](docs/PLAN.md) and split it into milestones, each with its own GitHub issue. Every milestone went through a pull request with CI before I merged and tagged it.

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

I built part of this project with Code0, which runs a coding agent inside VS Code and gives it a code graph of the repo. That agent reads `AGENTS.md`, so it follows the same rules as everyone else working here. I also used another AI coding assistant for setup, implementation and tests. Either way, I checked each result by running the tests, reading the code it pointed to, or trying the app in a browser.

The four Code0 sessions are in the [Code0 activity log](docs/CODE0_LOG.md), with the prompts, what I kept and what I checked.

### 1. Understanding the application

I had it trace how the home page's database status gets from React through the Vite proxy to Express and Mongoose. The trace showed that the health check reads Mongoose's cached connection state and never actually pings the database. I checked this against `server/src/db.js`, and no code changed. [Screenshot](docs/screenshots/code0-1-understanding.jpg)

### 2. API design review

Before the cases API existed, I asked what should happen when one user requests another user's complaint. The answer was to query by case id and user id together, return 404 and not 403, and only take the user id from the signed session. The API works that way, and a test with two real accounts checks it on reads, updates, deletes and contacts. [Screenshot](docs/screenshots/code0-2-ownership.jpg)

### 3. Debugging

With the API down, the home page showed a raw JSON parse error and no landing page. Code0 found two causes, wrote a failing client test first, and then fixed both. I checked it in the browser before and after. [Before the fix](docs/screenshots/code0-3-debugging-before.webp), [prompt](docs/screenshots/code0-3-debugging-prompt.jpg), [result](docs/screenshots/code0-3-debugging-result.jpg)

### 4. Testing

Table-driven tests for the escalation dates: response periods, last filing days, 31 January, 29 February, and which action wins when several apply. Code0 worked out the expected dates by hand while its Test Writer drafted the tests, and the two matched. I checked the 31 January case by hand myself. The session hit a usage limit partway, so I switched the agent behind Code0. The new one failed to start once on a sandbox timeout, then ran the suite, and all 30 escalation tests passed. [Prompt](docs/screenshots/code0-4-testing.jpg), [Test Writer's draft](docs/screenshots/code0-4-test-writer.webp), [agent switch](docs/screenshots/code0-4-codex-switch.jpg)

## Known limitations

- India only, and amounts are in rupees.
- The rules are simplified summaries of regulations, and regulations change. Check the current rule, your eligibility and the deadline at the linked source before you file.
- Dates are calendar estimates in UTC, worked out from the contacts you enter. The banking rule covers new complaints under the RBI's July 2026 scheme.
- Some dates need a fact only you have: the payment system's response period for a bank complaint, and the cause-of-action date for the consumer commission. Until you add them, Redress can't give those dates, so it asks for them under the ladder.
- AirSewa's timeline depends on the complaint category, so Redress links to AirSewa and doesn't calculate it.
- Redress doesn't send emails or notifications. You can add the last filing day to your own calendar from the case page.
- It doesn't store documents. Keep your receipts and emails yourself. The case file records their reference numbers.
- The live demo is on a free plan that sleeps after about 15 minutes with no visitors, so the first request after that is slow.
