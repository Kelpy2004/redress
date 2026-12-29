# AGENTS.md

Read by every coding agent working in this repo, including the one Code0 drives, and by the people working with them.

## The project

Redress tracks a consumer complaint from the first ticket to the ombudsman. Scope, data model, API and milestones are in `docs/PLAN.md`. Read the relevant section before adding a feature, and don't build anything the plan marks out of scope.

## Layout

- `server/`: Express 5 API on Node 26, Mongoose 9, Zod 4. `src/app.js` builds the app, `src/index.js` starts it.
- `client/`: React 19 on Vite 8.
- `apps/` and `packages/`: the global version, in TypeScript 7. The live app doesn't use any of it yet. The plan is in `docs/GLOBAL_PLAN.md`.
  - `packages/rules/`: rule engine, country packs, solver and rule drafting.
  - `packages/casefile/`: case files that sync and that the server can't read.
  - `apps/api/`: Fastify 5 and PostgreSQL. Stores the encrypted cases and serves the built web app.
  - `apps/web/`: Next.js 16, exported as plain files. Guide pages, and the app that runs on the device.
- `docs/`: plan, Code0 log, screenshots.

## Commands (repo root)

| Command             | What it does                                                                                     |
| ------------------- | ------------------------------------------------------------------------------------------------ |
| `npm run dev`       | API on :5000 and client on :5173 (Vite proxies `/api`)                                           |
| `npm test`          | Vitest in every workspace                                                                        |
| `npm run lint`      | oxlint over the whole repo                                                                       |
| `npm run typecheck` | TypeScript in `packages` and `apps`                                                              |
| `npm run format`    | Prettier over the whole repo                                                                     |
| `npm run check`     | format check, lint, types, tests, both builds. Must pass before anything is called done          |
| `npm run knip`      | unused files, exports and dependencies. Runs in CI, since Smart App Control blocks it on Windows |

## Working rules

The four rules below are copied as published from [andrej-karpathy-skills](https://github.com/multica-ai/andrej-karpathy-skills) (MIT).

**Tradeoff:** These guidelines bias toward caution over speed. For trivial tasks, use judgment.

### 1. Think Before Coding

**Don't assume. Don't hide confusion. Surface tradeoffs.**

Before implementing:

- State your assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them - don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing. Ask.

### 2. Simplicity First

**Minimum code that solves the problem. Nothing speculative.**

- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

Ask yourself: "Would a senior engineer say this is overcomplicated?" If yes, simplify.

### 3. Surgical Changes

**Touch only what you must. Clean up only your own mess.**

When editing existing code:

- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it - don't delete it.

When your changes create orphans:

- Remove imports/variables/functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless asked.

The test: Every changed line should trace directly to the user's request.

### 4. Goal-Driven Execution

**Define success criteria. Loop until verified.**

Transform tasks into verifiable goals:

- "Add validation" → "Write tests for invalid inputs, then make them pass"
- "Fix the bug" → "Write a test that reproduces it, then make it pass"
- "Refactor X" → "Ensure tests pass before and after"

For multi-step tasks, state a brief plan:

```
1. [Step] → verify: [check]
2. [Step] → verify: [check]
3. [Step] → verify: [check]
```

Strong success criteria let you loop independently. Weak criteria ("make it work") require constant clarification.

## Conventions

- ES modules, named exports, kebab-case file names. Match the style of the file you are in.
- Validate untrusted input once, where it enters: Zod schemas in route handlers for HTTP input, Mongoose schemas for what gets stored. Code inside the app trusts its own arguments.
- Report HTTP errors by throwing (or passing to `next`) an `HttpError(status, message)`. The error middleware is the only code that writes error responses, always shaped `{ error: { message, details? } }`.
- Every query for user data filters by the signed-in user's id. Another user's record answers 404, not 403.
- Store dates as UTC `Date`. All deadline arithmetic lives in the escalation module and has unit tests.
- Secrets live in `server/.env`, which is git-ignored. A new variable goes into `server/.env.example` and `server/src/config.js` in the same change.
- No new dependency without a reason you can state in one sentence. Prefer what the platform already has: `node:crypto`, `fetch`, `node --watch`, `--env-file`.

## Before each commit

Check the branch diff for these and remove them.

- Comments that narrate what the next line does. Comment on why, and only when it isn't obvious.
- try/catch that swallows, logs-and-rethrows, or wraps errors on paths that can't fail in practice.
- Defensive checks for states the code can't reach.
- Options, parameters, config or abstractions nobody asked for.
- Unused exports, files and dependencies, and leftover `console.log`.
- Vague names: `data`, `info`, `handleStuff`, `utils.js`, `helpers.js`.
- Nesting where an early return reads better.
- UI on autopilot: stock fonts, purple gradients on white, predictable card grids. Each screen should look designed for this app.
- Copy and docs padded with filler or hype ("seamless", "robust", "leverage", "comprehensive").

## Tests

- Server logic: write the failing test first, then the code that makes it pass.
- API tests use Supertest against a real MongoDB test database, not mocked models.
- A test's name says which behaviour would break. Expected values are literals worked out by hand.
- Mock only the edges you don't own: the network in client tests, the clock where dates matter.

## Honesty

- `docs/CODE0_LOG.md` records the developer's own Code0 sessions. Agents never write, invent or fill in entries.
- Don't claim something works without running the command that proves it. Say what you didn't verify.
- Escalation rules summarise regulations. Each one carries its source, so don't change a number without checking that source.
