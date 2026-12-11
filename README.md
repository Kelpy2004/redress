# Redress

Track a consumer complaint from the first ticket to the ombudsman.

> In development. Scope, design and milestones are in [docs/PLAN.md](docs/PLAN.md).

## Problem

In India, a complaint that a company won't resolve can go to a regulator: the RBI Ombudsman for banks and payment apps, the Insurance Ombudsman, the National Consumer Helpline, and then a consumer commission. Most of these levels open only after the company has had a set time to reply, and most close after a deadline. Few people know the rules, and ticket numbers and dates get lost along the way.

Redress keeps a private file for each complaint and works out when the next level opens and the last day to use it.

## Features

Planned for the first release:

- A private list of your complaints
- A case file for each one: company, sector, amount at stake, the outcome you want
- A timeline of every contact, with ticket numbers and promised dates
- The next escalation step for each case, with the rule behind it and its source
- A dashboard of what needs action today
- A printable case file to attach to an ombudsman or Helpline complaint

Progress is tracked in the [milestones](docs/PLAN.md#12-milestones).

## Tech stack

| Layer    | Choice                                      |
| -------- | ------------------------------------------- |
| Database | MongoDB (Atlas or local) through Mongoose 9 |
| API      | Node.js 26, Express 5, Zod 4                |
| Client   | React 19, Vite 8                            |
| Tests    | Vitest 5, Supertest, Testing Library        |
| Quality  | oxlint, Prettier, knip, GitHub Actions      |

## Architecture

The current design is in [docs/PLAN.md](docs/PLAN.md#6-architecture).

## Setup

You need Node.js 22.12 or newer and a MongoDB database: a free Atlas cluster or a local `mongod`.

```bash
git clone https://github.com/Kelpy2004/redress.git
cd redress
npm install
cp server/.env.example server/.env
```

On Windows PowerShell, the last line is `Copy-Item server\.env.example server\.env`. Set `MONGODB_URI` and generate `JWT_SECRET` using the command in the example file. Set `MONGODB_URI_TEST` to a separate database named `redress_test` for the API tests.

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

On Windows PowerShell: `$env:NODE_ENV = 'production'; npm start`.

## Tests and checks

```bash
npm test          # all tests
npm run check     # format, lint, tests and build, the same checks CI runs
```

## Screenshots and demo

Added once the screens are built.

## AI development experience (Code0)

Written up at the end of the project from [docs/CODE0_LOG.md](docs/CODE0_LOG.md).

## Known limitations

The running list is in [docs/PLAN.md](docs/PLAN.md#14-known-limitations-so-far).
