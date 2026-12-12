# Code0 activity log

Written by the developer during or right after each Code0 session. Record what actually happened, including what Code0 got wrong and what you threw away. The README's "AI development experience" section is built from these entries.

The assessment asks for 3 to 5 activities. The planned ones are in `docs/PLAN.md`, section 13.

## Template

Copy this block for each activity.

```markdown
### N. Activity type: short title

- Date:
- Milestone and commit:
- Agent CLI behind Code0:
- Code0 feature used (Code Graph, Feature Mapping, Chat, Plans & Tasks):
- Goal:
- Prompt (paste it):
- What Code0 produced:
- What I checked myself, and how (tests run, requests sent, code read, Compass):
- What I changed or rejected, and why:
- Outcome:
```

## Entries

### 1. Understanding the application: where "database connected" comes from

- Date: 11 December 2026
- Milestone and commit: M0, `9e29b05`
- Agent CLI behind Code0: Claude Code
- Code0 feature used: Chat
- Goal: Before building anything, understand how the home page's status line gets from MongoDB to the screen.
- Prompt: "Explain how the Redress home page gets its database status. Trace the request from React to the Express route and the Mongoose code. Does each request send a new database ping? Show me the exact files and lines so I can check. Please leave the files unchanged."
- What Code0 produced: A trace of the whole path. React requests `/api/health`, Vite's dev server proxies it to Express on port 5000, the health route calls `isDbConnected()` in `server/src/db.js`, and that function only reads `mongoose.connection.readyState`. It pointed out that nothing pings the database on each request, so the page can say "connected" for a few seconds after the connection drops.
- What I checked myself, and how: Opened `server/src/db.js`: line 12 returns `mongoose.connection.readyState === ConnectionStates.connected`, so the health route reads a cached state and sends no ping, as Code0 said.
- What I changed or rejected, and why: Nothing to change. A cached state is fine for a status line, and a ping per request would add a database round trip to every health check.
- Outcome: I understood the request path before adding features, and used the trace for the architecture section of the README. No code changed.

### 2. API design review: what happens when Ravi asks for Mira's complaint

- Date: 11 December 2026
- Milestone and commit: M2, `9e95048` (ownership tests) and `dba0129` (cases API)
- Agent CLI behind Code0: Claude Code
- Code0 feature used: Chat
- Goal: Decide how the cases API should treat a signed-in user asking for someone else's complaint, before the routes were written.
- Prompt: "Read docs/PLAN.md sections 7–9. Suppose Mira creates a complaint and Ravi signs in with his own account and requests Mira’s complaint by ID. Show me the Mongoose query Redress should use and the HTTP status Ravi should receive. Explain where the server gets Ravi’s user ID. Leave all files unchanged."
- What Code0 produced: A design review. Query every case by both its id and the signed-in user's id, so another user's case is simply not found. Answer 404 rather than 403, so the API doesn't confirm the case exists. Treat a malformed id as 404 too. Take the user's id only from the signed JWT, never from the request body. Move the session check into shared middleware, and make cookie parsing available to the cases routes.
- What I checked myself, and how: Ran the cases tests: the two-account test, where Ravi gets 404 for Mira's case, passes against the real test database. Read `ownedCase()` in `server/src/routes/cases.js`: it filters on the case id and `req.user._id`.
- What I changed or rejected, and why: I kept all of it. Code0 reviewed the design and did not write the cases API; it was implemented afterwards with another AI coding assistant, following this review.
- Outcome: Every case query in `server/src/routes/cases.js` filters on `{ _id, userId }`. `server/test/cases.test.js` registers two real accounts and checks that the second gets a 404 for the first one's case, on reads, updates, deletes and events.

### 3. Debugging: the home page broke while the API was down

- Date: 12 December 2026
- Milestone and commit: M4, released with the client
- Agent CLI behind Code0: Claude Code
- Code0 feature used: Chat (it also handed the bug to its Bug Hunter agent for a second trace)
- Goal: With only the client running, the home page showed "Failed to execute 'json' on 'Response': Unexpected end of JSON input" and no landing page. Find the cause and fix it test first.
- Prompt: "Bug: when the API is down or still starting, the Redress home page shows 'Failed to execute 'json' on 'Response': Unexpected end of JSON input' and the landing page never renders. To reproduce: run only `npm run dev -w client` and open http://localhost:5173. … Expected: a plain-language message that the server can't be reached, with a retry, and signed-out visitors still see the landing page. Follow AGENTS.md. Find the root cause before proposing a fix. Write a failing client test first, then the smallest fix that makes it pass. Don't commit."
- What Code0 produced: Two causes. `client/src/api.js` parsed the body as JSON before checking the status, and the Vite proxy's 500 had an empty body, so parsing threw and the browser's own message reached the page. `client/src/App.jsx` left `user` undefined on any error other than 401, so nothing rendered where the landing page should be. It wrote a test that returns an empty 500 and watched it fail ("Unexpected end of JSON input"), then changed `api.js` to throw the same "server could not be reached" message for a body that isn't JSON, and set `user` to null whenever the session check fails.
- What I checked myself, and how: Before the fix I ran `npm run dev -w client` and saw the raw error with no landing page. After the fix I ran it again and saw the plain message, a Retry button and the landing page. I ran `npm test -w client` (4 passed) and read the diff in the three files.
- What I changed or rejected, and why: Bug Hunter suggested keeping the HTTP status on the error. I agreed with leaving it off, because the API always answers in JSON. Code0 had not run the full `npm run check` or a browser check; both were run afterwards and passed.
- Outcome: Visitors get a plain message, a Retry button and the landing page when the API is unreachable, and every other screen shows the same message for a proxy 502 or 504 instead of a parser error.

### 4. Testing: date boundaries in the escalation engine

- Date: 12 December 2026
- Milestone and commit: M3, `52d3db7`, released in v0.4.0
- Agent CLI behind Code0: Claude Code, then Codex (GPT-6.2-Astra, high reasoning) after my Claude account hit its weekly limit
- Code0 feature used: Chat
- Goal: Table-driven tests for every sector's dates in `server/src/escalation/rules.js`, without changing the rules.
- Prompt: Asked for table-driven Vitest tests with hand-worked expected values, covering the banking response period and the last filing day, a complaint filed only by phone, accepted decisions, a complaint received on 31 January, a rejected airline reply, a cause of action on 29 February 2024, which action wins when several apply, 14 against 15 days left, and a newer promise replacing a broken one. It was told not to change `rules.js`, to stop and explain any failure, and not to commit. After switching to Codex I asked it to continue the same tests and run the server suite.
- What Code0 produced: On Claude Code, it handed the draft to its Test Writer specialist and, while that ran, worked out the expected dates by hand from `rules.js`; the two matched, and it added 18 new boundary tests before the limit stopped it. Codex first failed to start: its Windows sandbox helper timed out. After I closed the Codex desktop app (which shares the same sandbox folder) and retried, it worked. Codex checked the tests against PLAN section 5, changed nothing, and ran them: all 30 escalation tests passed. The database tests could not run inside its sandbox, which has no network access.
- What I checked myself, and how: Worked out by hand that a complaint received on 31 January 2027 reaches its one-month mark on 28 February 2027 (and 29 February in 2028), and checked the test expects the same.
- What I changed or rejected, and why: Nothing in `rules.js`. The tests found no bug; the engine matched the plan. The full suite was run outside the sandbox afterwards: 49 server and 4 client tests passed.
- Outcome: 30 escalation tests with hand-checked dates. Merged in PR #10 and released as v0.4.0.
