# Redress: project plan

Status on 13 Dec 2026: every milestone below is released, and the app is live at https://redress-ccta.onrender.com.

## 1. The problem

Getting a refund or a fix out of a company in India takes persistence, and the formal routes for pushing back have rules most people never learn.

The last twelve months, as reported (check each primary source before quoting a figure in the README):

- Complaints to the RBI Ombudsman rose 24% in FY 2025-26, to about 3.68 lakh. Pending refunds for failed digital payments and slow loan closures kept coming up. [1]
- The National Consumer Helpline handled about 1.66 lakh refund grievances between April 2025 and July 2026. E-commerce accounted for about one lakh of them. [2]
- IndiGo cancelled more than 4,000 flights in the first days of December 2025, leaving lakhs of passengers chasing refunds. [3]
- LocalCircles found dark patterns on 94% of India's most-used apps and sites (Nov 2026), and cancellation trouble among 60% of OTT subscribers (Sep 2026). [4] [5]
- First-line support is increasingly a chatbot. In Gartner's 2026 survey, 87% of customers said companies using GenAI for service must offer a way to reach a human. [6]

The escalation routes work when people use them. The Helpline got back more than ₹105 crore before anyone went to court [2], and RBI ombudsman offices disposed of 96% of their complaints [1]. But each route has entry conditions and deadlines. The RBI route has separate response and filing periods. The current rule and its exceptions appear in section 5. An e-commerce platform's grievance officer must acknowledge within 48 hours and resolve within a month. A consumer commission case has a two-year limit. People lose ticket numbers, miss windows, or give up after the third round with a chatbot.

The UK has Resolver, a free service that walks people through a complaint up to the ombudsman [7]. Research for this plan found nothing personal for India that tracks one complaint against these rules.

## 2. What Redress does

Redress is a private case file for each complaint. You log what happened and every contact with the company. Redress shows where the case stands on the escalation ladder, when the next level opens, and the last day to use it.

It is not a complaint-filing service, a public review site, or legal advice.

## 3. Users and workflows

The user is anyone chasing a refund, reversal or repair from a bank, NBFC or payment app, insurer, e-commerce platform, airline or subscription service.

| #   | Workflow                                                                                                                                                  | Done when                                               |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| W1  | Open a case: company, sector, what happened, amount at stake, outcome wanted, first ticket number                                                         | the case shows in the list with its ladder              |
| W2  | Log each contact: complaint filed, reply received, promise made ("refund in 7 working days"), follow-up, escalation filed, each with its reference number | the timeline shows it and the next step is recalculated |
| W3  | See the next step: current level, when the next one opens, last day to file, days left                                                                    | the case page shows it, with the rule's source          |
| W4  | See what needs action today: escalation open, promised date passed, deadline within 14 days                                                               | the dashboard lists those cases first                   |
| W5  | Print a case file: the chronology with every reference number, to attach to an ombudsman, Helpline or e-Jagriti complaint                                 | the print view fits A4                                  |
| W6  | Close a case as resolved (with the amount recovered) or abandoned                                                                                         | dashboard totals update                                 |

## 4. Scope

MVP:

- accounts
- cases (create, read, update, delete)
- timeline events
- escalation engine for banking, insurance, e-commerce and airlines, plus a fallback ladder
- dashboard
- printable case file
- validation and error handling throughout
- tests

Stretch, only once the MVP is done and tested:

- calendar (.ics) export of deadlines
- telecom and OTT ladders
- search
- a demo account with seed data
- a warning when a note contains something shaped like a card, account or Aadhaar number

Out of scope: email or SMS reminders, filing on the user's behalf, uploading documents, legal advice and an admin panel.

## 5. Escalation rules

Rules live in `server/src/escalation/rules.js`, each with a link to its source and to the portal where the complaint is filed. Each sector returns the authority above the company, with the dates it opens and closes. Put the company below it and the consumer commission (filed on [e-Jagriti](https://e-jagriti.gov.in/)) above it, and that's the case's ladder. The engine is pure functions with unit tests. Every number below has to be checked against its source while implementing, and the last column tracks that.

| Sector     | Ladder                                   | When the next level opens                                                                                                       | Filing window                                                                  | Source                                                                                                                                       | Checked         |
| ---------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| Banking    | Company, then RBI Ombudsman              | Unsatisfactory reply, or the longer of 30 days and the applicable payment-system period without a reply                         | 90 days from the later of expiry of the response period and last communication | [RBI 2026 FAQ, questions 16 and 17](https://rbi.org.in/Scripts/FAQDisplay.aspx?Id=153)                                                       | yes             |
| Insurance  | Insurer, then Insurance Ombudsman        | Unsatisfactory decision or one calendar month without a response to the written representation                                  | One year from the decision or expiry of the response period                    | [CIO FAQ, rule 14](https://www.cioins.co.in/Faqs)                                                                                            | yes             |
| E-commerce | Grievance officer, then Helpline         | 48 hours to acknowledge and one calendar month for redress. The helpline is also available earlier.                             | Commission limitation runs separately                                          | [E-Commerce Amendment Rules 2026](https://consumeraffairs.gov.in/public/upload/files/E%20Commerce%20Amendment%20Rules%202026_1789128659.pdf) | yes             |
| Airlines   | Airline, then AirSewa                    | Dissatisfaction with the nodal officer's response or expiry of the configured category timeline. Check AirSewa for that period. | Commission limitation runs separately                                          | [Ministry of Civil Aviation](https://civilaviation.gov.in/index.php/grivance)                                                                | yes             |
| Other      | Company, then National Consumer Helpline | 30 days is a Redress follow-up reminder                                                                                         | Commission limitation runs separately                                          | [National Consumer Helpline](https://consumerhelpline.gov.in/)                                                                               | product default |

The ordinary consumer commission period is two years from the cause of action. Later filings may be admitted on sufficient cause. The case form accepts a separate cause-of-action date because the first ticket can be later. Prior proceedings and other eligibility conditions require individual review. [Consumer Protection Act guidance](https://consumerhelpline.gov.in/public/knowledgebasedetails/Consumer%20Protection%20Act%202019)

## 6. Architecture

```
Browser: React app (Vite)
   |  fetch /api/*   (dev: Vite proxies to :5000; production: same origin)
   v
Express API
   routes       HTTP in and out, Zod validation, auth guard
   services     business rules; escalation engine (pure functions, no I/O)
   models       Mongoose schemas
   middleware   auth, 404, error handler
   |
   v
MongoDB Atlas, free tier (any MongoDB 8 or newer works)
```

In production Express also serves `client/dist`, so it's one process on one origin with no CORS.

Client: pages for login, register, dashboard, case list, case and new case. A small `api.js` around `fetch` turns error responses into exceptions that carry the server's message. There's an auth context, and the styles are plain CSS with custom properties.

## 7. Data model

```js
User {
  email,          // unique, lowercased
  name,
  passwordHash,
  createdAt,
}

Case {
  userId,                 // ObjectId, indexed
  title, company,
  sector,                 // 'banking' | 'insurance' | 'ecommerce' | 'airline' | 'other'
  description,
  desiredOutcome,         // 'refund' | 'replacement' | 'repair' | 'service' | 'other'
  amountInr,              // >= 0
  status,                 // 'open' | 'escalated' | 'resolved' | 'abandoned'
  amountRecoveredInr,
  events: [Event],
  createdAt, updatedAt,
}

Event {                   // embedded in Case
  _id,
  type,                   // 'filed' | 'reply' | 'promise' | 'follow_up' | 'escalated' | 'resolved'
  level,                  // 'company' | 'ombudsman' | 'helpline' | 'airsewa' | 'commission'
  date,
  channel,                // 'email' | 'phone' | 'chat' | 'portal' | 'letter' | 'in_person'
  reference,              // ticket or complaint number
  note,
  promisedBy,             // optional date
  outcome,                // optional: 'rejected' | 'partial' | 'accepted'
}
```

Events are embedded because they belong to one case, a case only has tens of them, and the case page always needs them together. That is one read per page, and `$push` and positional updates are atomic.

Indexes: `users.email` is unique, and `cases { userId: 1, status: 1, updatedAt: -1 }` serves the list and the dashboard.

The dashboard figures come from one aggregation over the user's cases: counts by status, money at stake in open cases, money recovered.

## 8. API

| Method | Path                             | Success                         | Errors        |
| ------ | -------------------------------- | ------------------------------- | ------------- |
| POST   | `/api/auth/register`             | 201, user, sets session cookie  | 400, 409      |
| POST   | `/api/auth/login`                | 200, user, sets session cookie  | 400, 401      |
| POST   | `/api/auth/logout`               | 204                             |               |
| GET    | `/api/auth/me`                   | 200, user                       | 401           |
| GET    | `/api/cases?status=&sector=`     | 200, list                       | 400, 401      |
| POST   | `/api/cases`                     | 201, case                       | 400, 401      |
| GET    | `/api/cases/:id`                 | 200, case with its next step    | 401, 404      |
| PATCH  | `/api/cases/:id`                 | 200, case                       | 400, 401, 404 |
| DELETE | `/api/cases/:id`                 | 204                             | 401, 404      |
| POST   | `/api/cases/:id/events`          | 201, case                       | 400, 401, 404 |
| PATCH  | `/api/cases/:id/events/:eventId` | 200, case                       | 400, 401, 404 |
| DELETE | `/api/cases/:id/events/:eventId` | 200, case                       | 401, 404      |
| GET    | `/api/dashboard`                 | 200, totals and the action list | 401           |
| GET    | `/api/health`                    | 200, `{ status, database }`     |               |

Every error has the same shape: `{ "error": { "message": "...", "details": { "field": "problem" } } }`.

## 9. Validation and error handling

| Situation                                    | Response                                                      |
| -------------------------------------------- | ------------------------------------------------------------- |
| Body fails its Zod schema                    | 400 with a message per field                                  |
| Malformed JSON                               | 400                                                           |
| Malformed id in the path                     | 404                                                           |
| Record belongs to another user               | 404                                                           |
| Email already registered                     | 409                                                           |
| No session, or an expired one                | 401                                                           |
| Unknown `/api` route                         | 404, JSON                                                     |
| Anything else                                | 500 with a generic message, details only logged on the server |
| Missing settings or database down at startup | process exits with a readable message                         |

In the client: field errors shown next to the field, forms disabled while submitting, loading and empty states on every list, and a visible message when the API can't be reached.

## 10. Security basics

- Passwords hashed with scrypt from `node:crypto`, so no native add-on.
- Session: a signed JWT in an httpOnly, SameSite=Lax cookie, marked Secure in production.
- Helmet headers and a 100 kb JSON limit. Rate limiting on login and register is a stretch goal.
- Store only what the workflows need. The form warns against entering card, account or Aadhaar numbers. Ticket numbers are enough.

## 11. Testing

| Layer             | Tools                                                                | What it covers                                                                                                 |
| ----------------- | -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Escalation engine | Vitest                                                               | table-driven dates for every ladder: reply or no reply, rejection, boundary days, leap years, UTC              |
| API               | Vitest, Supertest, a real MongoDB test database (`MONGODB_URI_TEST`) | sign-up and login, validation errors, ownership (user B gets 404 for user A's case), events, dashboard figures |
| Client            | Vitest, Testing Library                                              | forms show server errors, case page shows the next step, dashboard empty state                                 |
| Manual            | checklist in the README                                              | W1 to W6 end to end before submission, with screenshots                                                        |
| CI                | GitHub Actions                                                       | format, lint, tests, build and knip on every push                                                              |

## 12. Milestones

| #   | Milestone               | Output                                                                                |
| --- | ----------------------- | ------------------------------------------------------------------------------------- |
| M0  | Environment             | this repo: tooling, CI, agent rules, plan. Done                                       |
| M1  | Accounts                | register, login, logout and me, with tests                                            |
| M2  | Cases and events API    | models, routes and ownership checks, with tests                                       |
| M3  | Escalation engine       | rules with sources checked and the next-step calculation, with unit tests             |
| M4  | Client                  | design pass first, then auth screens, case list, new case and case page               |
| M5  | Dashboard and case file | aggregation, action list, print view                                                  |
| M6  | Finish                  | known limitations, README, screenshots, a short demo video, and deploy if time allows |

## 13. Where Code0 fits

Code0 (CodeZero) drives a coding-agent CLI installed on the developer's machine. That agent reads this repo's `AGENTS.md`, so the same rules apply inside Code0.

Planned activities. Log each in `docs/CODE0_LOG.md` as it happens, including what Code0 got wrong.

1. **Understanding the application** (M1): map how the scaffold fits together with Code Graph and Chat, check the answer against the code, and use it for the README's architecture section.
2. **Creating the API** (M2): plan and build the cases API with Plans & Tasks. Review the plan before approving it, then verify with Supertest and `server/requests.http`.
3. **Database integration** (M2, M5): the case schema, its indexes and the dashboard aggregation. Check the results in Compass and with `explain()`.
4. **Debugging** (any milestone): the first real bug that turns up, reproduced with a failing test before the fix. Don't stage a bug for the log.
5. **Testing or refactoring** (M3, M6): escalation-engine tests, or tidying duplicated validation.

## 14. Known limitations so far

- The rules are simplified summaries of Indian regulations. They are not legal advice, and they can change.
- India only, with amounts in rupees.
- No reminders: you have to open the app to see what's due.
- On the development machine, Windows Smart App Control blocks MongoDB's own binaries and knip's parser. The dev database runs on MongoDB Atlas's free tier, and knip runs in CI. Atlas was picked over MongoDB in WSL2 because the demo deployment needs a cloud database anyway, and it needs no admin install or reboot.

## Sources

1. RBI Ombudsman FY 2025-26: [Moneylife](https://www.moneylife.in/article/digital-payment-failures-and-loan-closure-woes-drive-rbi-ombudsman-complaints-to-368-lakh/82351.html), [Policy Edge](https://www.policyedge.in/p/rbi-ombudsman-complaints-rise-24-in-fy-202526-refund-and-loan-closure-problems-recur)
2. National Consumer Helpline refunds: [Free Press Journal](https://www.freepressjournal.in/business/national-consumer-helpline-facilitates-over-105-crore-in-refunds-to-consumers-across-35-sectors), [News On AIR](https://newsonair.gov.in/national-consumer-helpline-facilitates-refunds-of-more-than-105-cr-rupees-at-pre-litigation-stage/)
3. IndiGo, December 2025: [Khaleej Times timeline](https://www.khaleejtimes.com/business/aviation/india-indigo-flight-cancellations-cause-timeline), [The Tribune on refunds](https://www.tribuneindia.com/news/india/indigo-crisis-refunds-of-rs-610-crore-processed-so-far-says-government)
4. LocalCircles dark patterns study: [YourStory](https://yourstory.com/2026/11/94-of-indias-most-used-online-platforms-still-use-dark-patterns-localcircles), [Moneylife](https://www.moneylife.in/article/94-percentage-of-indias-most-used-online-platforms-still-use-dark-patterns-localcircles/82267.html)
5. LocalCircles OTT survey: [News Karnataka](https://newskarnataka.com/business/60-ott-users-report-cancellation-issues-survey/08092026/)
6. [Gartner press release, 4 Aug 2026](https://www.gartner.com/en/newsroom/press-releases/2026-08-04-gartner-survey-finds-87-percent-of-customers-say-companies-using-genai-for-customer-service-must-provide-access-to-a-human-agent0)
7. [Resolver complaints service](https://www.resolver.co.uk/service_types/resolver-complaints)
