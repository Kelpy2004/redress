# Redress global: plan and architecture

Written on 28 Dec 2026. The first milestone, the rule engine with packs for six regions, is built in `packages/rules`. Everything else here is planned. The live app still runs the code described in [PLAN.md](PLAN.md).

## 1. What stops Redress from working outside India

- The rules are code. `server/src/escalation/rules.js` has one function per Indian sector, so each new country means new code and a new release.
- The ladder always has three rungs: company, authority, commission. In other countries routes run side by side, and some open before you've complained to the company at all.
- A rule has no start date. When a regulator changes a period, old and new complaints need different answers on the same day.
- Amounts are in rupees, dates are formatted for India, and all the text is in English.
- You have to open the app to find out that a deadline is close.
- You type in every contact by hand, which is the most tedious step and the easiest one to give up on.

## 2. The problem outside India

It's the same problem with different names. A regulator or ombudsman exists, it only opens after a set wait, it closes after a set time, and most people don't know that.

- In a September 2026 survey for Canada's banking ombudsman, 51% of adults said they wouldn't know what to do with an unresolved complaint about a financial service. Only 22% knew they could go to a free, independent ombudsman. [1]
- The rules keep moving. In 2026 the UK cut its telecoms wait from 8 weeks to 6 [2] and agreed to do the same for energy without setting a date [3]. India's RBI brought in a new ombudsman scheme. The EU published new flight rules that apply from 23 October 2027 [4].

The second point decides the design. A static guide goes out of date within months, so rules have to be data with dates and sources, and something has to watch those sources.

Two kinds of product already exist. [Resolver](https://www.resolver.co.uk/service_types/resolver-complaints) walks people through complaints about UK businesses. AI agents like Pine contact the company for you. The research for this plan didn't find one that covers several countries and shows the rule, its source and the exact last day.

## 3. What the global version does

| Today                                      | Global version                                                                                                     |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| Five Indian sectors, one fixed ladder      | Pick your country, the company's country and the sector. You see every route open to you, including cross-border   |
| You type each contact                      | Forward the company's email or upload a letter. Redress fills in the contact, and you confirm it before it's saved |
| You open the app to see deadlines          | Email, push notification and a calendar feed that updates itself when a date moves                                 |
| Rules checked by hand on 12 Dec 2026       | Source pages checked every week. A change becomes a proposed edit that a person reviews                            |
| A printed case file with reference numbers | An evidence pack: the timeline, an index and the documents themselves in one PDF                                   |
| Drafts in English                          | Drafts in the language the authority accepts, built from confirmed facts only                                      |
| Nothing public except the home page        | A free guide page per country and sector, made from the same rules, so people find Redress by searching            |

It still won't file for you, give legal advice or publish reviews of companies.

## 4. Countries

These are in `packages/rules/packs`. Each number comes from the linked page, and `npm run check-sources -w @redress/rules` checks that the page still has it. It can't read PDFs, so the Indian e-commerce rule has to be checked by hand.

| Region    | Route                                     | Opens                                                                         | Closes                                                     | Source                                                                                                                                                                           |
| --------- | ----------------------------------------- | ----------------------------------------------------------------------------- | ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| UK        | Financial Ombudsman, banks and insurance  | Final response, or 8 weeks                                                    | 6 months from the final response, 6 years from the problem | [Financial Ombudsman](https://www.financial-ombudsman.org.uk/consumers/how-to-complain)                                                                                          |
| UK        | Financial Ombudsman, payments             | Final response, or 15 business days                                           | same                                                       | [FCA](https://www.fca.org.uk/consumers/how-complain)                                                                                                                             |
| UK        | Communications Ombudsman or CISAS         | Deadlock letter, or 6 weeks (8 weeks for complaints made before 8 April 2026) | 12 months from the letter                                  | [Communications Ombudsman](https://www.commsombudsman.org/faqs)                                                                                                                  |
| UK        | Energy Ombudsman                          | Deadlock letter, or 8 weeks                                                   | 12 months from the letter                                  | [Energy Ombudsman](https://www.energyombudsman.org/faqs)                                                                                                                         |
| UK        | AviationADR or CEDR                       | Final response, or 8 weeks                                                    | 12 months from the final response                          | [Civil Aviation Authority](https://www.caa.co.uk/air-passengers/travel-problems-and-rights/travel-complaints/alternative-dispute-resolution/)                                    |
| EU        | Flight enforcement body                   | Airline's reply, or 2 months                                                  | "Reasonable" time, no fixed limit                          | [Your Europe](https://europa.eu/youreurope/citizens/travel/passenger-rights/air/index_en.htm)                                                                                    |
| EU        | European Consumer Centre                  | Any time, if the seller is in another member country, Iceland or Norway       | None stated                                                | [European Commission](https://commission.europa.eu/topics/consumers/consumer-rights-and-complaints/resolve-your-consumer-complaint/european-consumer-centres-network-ecc-net_en) |
| Canada    | OBSI, banks                               | Final response, or after 56 days                                              | 180 days from the final response                           | [OBSI](https://obsi.ca/en/how-we-work/faqs/)                                                                                                                                     |
| Australia | AFCA                                      | Firm's response, or 30 days                                                   | 2 years from the response, 6 years from finding out        | [Law Handbook SA](https://www.lawhandbook.sa.gov.au/ch09s04.php)                                                                                                                 |
| Australia | Telecommunications Ombudsman              | Any time, faster if you complain to the provider first                        | Not confirmed                                              | [TIO](https://www.tio.com.au/make-a-complaint)                                                                                                                                   |
| US        | Consumer Financial Protection Bureau      | Any time                                                                      | None stated                                                | [CFPB](https://www.consumerfinance.gov/complaint/process/)                                                                                                                       |
| India     | The five sector routes and the commission | Same as the live app                                                          | Same as the live app                                       | [PLAN.md](PLAN.md#5-escalation-rules)                                                                                                                                            |

Next in line, once each has an official source that can be read: US airlines and phone companies, UK small claims, Singapore, Ireland, New Zealand and the UAE.

Card chargebacks are worth adding early because they work in every country. Visa's UK page says you usually have up to 120 days from the purchase, but your bank sets the actual limit [5]. It'll be a reminder to call the bank, not a deadline.

## 5. Technology

Each choice had to pass three tests. Does the product need it? Do employers ask for it? Can I explain it in an interview? In Stack Overflow's 2026 survey, PostgreSQL was used by 57.9% of respondents against 19.0% for MongoDB, Python by 58.0% and TypeScript by 43.8% [6].

| Part            | Choice                                              | Why this one                                                                                                                                                                              | Turned down                                                                                                                                                                  |
| --------------- | --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Main language   | TypeScript 7, strict                                | One language and one set of types from the database to the browser. The React code moves over a file at a time                                                                            | Go and Rust. Both are good, but they'd mean rewriting working code, and Windows Smart App Control on my machine can block the unsigned programs they compile to              |
| Second language | Python 3.12 with FastAPI, for documents and AI only | The best libraries for email, PDF and model evaluation are in Python, and that work has its own scaling and its own failures                                                              | Doing it in TypeScript. It would work, with weaker tools for the evaluation part                                                                                             |
| Web             | Next.js 16 with React 19                            | The guide pages have to be rendered on the server so search engines can read them. The signed-in app keeps the current design                                                             | Staying on Vite only. Fine for the app, wrong for public pages in several languages                                                                                          |
| API             | Fastify 5, Zod schemas, OpenAPI                     | Close to the Express code I have. The same schema validates a request, types it and documents it                                                                                          | NestJS. It's common in job ads, but its decorators need a build step and its structure is meant for bigger teams. If the jobs I want ask for it, only the HTTP layer changes |
| Database        | PostgreSQL with Drizzle                             | Cases, contacts, documents, deadlines and reminders point at each other, and "every deadline due tomorrow" is one indexed query. Row-level security keeps users apart inside the database | MongoDB. It suited one document per case. It doesn't suit reminders and documents that change on their own                                                                   |
| Background jobs | pg-boss, a queue inside PostgreSQL                  | A contact and the job it causes are saved in one transaction, so neither can exist without the other                                                                                      | Kafka and Redis queues. Another server to run, for a load PostgreSQL can carry                                                                                               |
| Sign-in         | Better Auth with passkeys and email links           | No passwords to store or leak, and the data stays in my database                                                                                                                          | Keeping my own JWT code. It was right for one form, but passkeys, account recovery and signing out other devices aren't worth writing by hand                                |
| Files           | S3 or any S3-compatible store                       | Uploads go straight from the browser with a short-lived link                                                                                                                              | Files in the database                                                                                                                                                        |
| Infrastructure  | Docker, Terraform, AWS (ECS Fargate, RDS, S3, SES)  | The same image runs everywhere, and a second region is the same Terraform module with other values                                                                                        | Kubernetes. Three small containers don't need it                                                                                                                             |
| Watching it     | OpenTelemetry to Grafana Cloud                      | One trace follows an email from upload through both languages to the saved contact                                                                                                        | Log files only                                                                                                                                                               |
| Tests           | Vitest, fast-check, Playwright, k6, pytest          | See section 12                                                                                                                                                                            |                                                                                                                                                                              |

## 6. Architecture

It's one product with one database and three containers. The API and the worker are the same code started two ways.

```mermaid
flowchart TB
  person([Person: browser or phone])
  assistant([AI assistant])
  mail([Forwarded email])

  subgraph region[One region]
    web[web: Next.js<br/>guide pages and the app]
    api[api: Fastify<br/>cases, routes, documents, accounts]
    worker[worker: same code as api<br/>reminders, exports, rule watch]
    docs[documents: Python, FastAPI<br/>reads emails and letters]
    db[(PostgreSQL<br/>data, row security, job queue)]
    files[(S3<br/>documents, exports)]
  end

  rules[[packages/rules<br/>engine and country packs]]
  llm[Hosted AI model]
  send[Email and push]
  sources[Regulator websites]

  person --> web --> api
  assistant -->|MCP, public rules only| api
  mail --> files
  api --> db
  api --> files
  worker --> db
  worker --> send
  worker --> docs
  docs --> files
  docs --> llm
  worker -->|weekly check| sources
  api -.uses.-> rules
  worker -.uses.-> rules
  web -.uses.-> rules
```

What happens when a company's email comes in:

```mermaid
sequenceDiagram
  actor P as Person
  participant A as api
  participant Q as PostgreSQL
  participant W as worker
  participant D as documents
  participant M as AI model
  P->>A: upload or forward the email
  A->>Q: save the document and a job, one transaction
  W->>Q: take the job
  W->>D: read this document
  D->>M: extract sender, date, reference, promise, outcome
  M-->>D: fields, each with the sentence it came from
  D->>D: drop any field whose sentence isn't in the email
  D-->>W: proposed contact
  W->>Q: save it as a proposal
  P->>A: confirm or correct it
  A->>Q: save the contact, work out the routes again, move the reminders
```

The repository becomes:

```
apps/
  web/            Next.js: guide pages and the signed-in app
  api/            Fastify, with one folder per module
                  accounts, cases, documents, reminders, rules
                  server.ts and worker.ts are the two ways to start it
services/
  documents/      Python: extraction and its evaluations
packages/
  rules/          engine, country packs, source check. Built
  contracts/      Zod schemas shared by web and api
infra/            Terraform
docs/
```

A module only uses another module through its exported functions, and a lint rule enforces it. If one ever has to become its own service, the cut is already there.

Going multi-region: each user has a home region, and their cases, documents and reminders stay in it. A region is a full copy of the stack with no data shared between copies. Only the guide pages and rule packs are the same everywhere. The first region is in the EU, because GDPR has strict rules on moving data out. India comes when there are enough users there.

## 7. Rule packs

A country is one YAML file. This is the UK telecoms rule, with both versions of the wait:

```yaml
- id: gb-telecom-adr
  name: Communications Ombudsman or CISAS
  sectors: [telecom]
  rules:
    - wait: 8 weeks
      opensOn: finalReply
      closes: [{ within: 12 months, of: [reply] }]
    - complaintsFrom: 2026-04-08
      wait: 6 weeks
      opensOn: finalReply
      closes: [{ within: 12 months, of: [reply] }]
  source:
    url: https://www.commsombudsman.org/faqs
    mentions: [8 April 2026, 6 weeks, 12 months]
    checkedOn: 2026-12-28
```

The engine takes the facts of a case and a date, and gives back every route with its state, opening day, last day and the facts it still needs. It has no database, no network and no clock of its own.

The decisions in it that matter most:

- An ordinary "no" from customer support doesn't open a UK ombudsman early. Only a final response or deadlock letter does. If Redress got this wrong, people would file too soon and be turned away.
- When two official pages disagree, the pack uses the later opening date. The Financial Ombudsman says 15 days for payments and the FCA says 15 business days, so it's 15 business days. A few days late does no harm, and a few days early gets you rejected.
- When two limits apply, the earlier one wins.
- If the company sends more emails after its final response, the filing window still runs from the first one.

Changing a rule is a pull request on the YAML file. The tests run, a person reads the source, and it's merged. Someone who knows consumer law but doesn't code can do that.

The weekly rule watch has two steps. A plain script checks that each page still contains the phrases in `mentions`. Only when one is missing does the AI model read the page and draft a new version of the rule, as a pull request with the old and new wording. It never merges anything.

## 8. Where AI is used, and where it isn't

| Job                                                | Who does it                                                            |
| -------------------------------------------------- | ---------------------------------------------------------------------- |
| Working out a date or whether a route is open      | The rule engine. Never the model                                       |
| Reading an email or a letter                       | The model proposes, the person confirms                                |
| Drafting the complaint                             | A template with the confirmed facts, and the model smooths the wording |
| Suggesting a sector from "my flight was cancelled" | The model picks from a fixed list                                      |
| Noticing a rule changed                            | A script first, then the model drafts, then a person approves          |

Rules for the model:

- Every extracted field comes with the sentence it was taken from. Code checks that the sentence is in the document, and drops the field if it isn't.
- An email can contain text written to trick a model. The extraction call has no tools and no access to other cases, and its output has to fit a fixed schema. The worst a bad email can do is propose a wrong contact, which the person sees before saving.
- Card, account and national ID numbers are masked before anything is sent out.
- People are told when they're reading AI-written text. The EU AI Act's transparency duties have applied since 2 August 2026 [7].

It's measured before it ships. There's a set of made-up emails and letters in several languages with the right answers written by hand. CI fails if accuracy per field drops, or if even one invented date gets through. Real users' documents never go into that set.

Cost: a typical email is about 3,000 tokens in and 500 out. At list prices on 28 Dec 2026, that's about $0.0006 on a small hosted model and $0.011 on a mid-size one. The model sits behind one function, so changing the provider changes one file. Each account gets a monthly limit.

## 9. Data

```mermaid
erDiagram
  USER ||--o{ CASE : owns
  CASE ||--o{ CONTACT : has
  CASE ||--o{ DOCUMENT : has
  CASE ||--o{ FILING : "sent to a route"
  CASE ||--o{ DEADLINE : "worked out"
  DOCUMENT ||--o| PROPOSAL : "read into"
  PROPOSAL |o--o| CONTACT : "confirmed as"
  DEADLINE ||--o{ REMINDER : sends
  CASE {
    uuid id
    uuid user_id
    char country
    char company_country
    text sector
    bigint amount_minor
    char currency
    date cause_date
  }
  DEADLINE {
    text route_id
    date opens
    date closes
    text rules_version
  }
```

- `DEADLINE` rows are a stored copy of the engine's answer, so the reminder job is one indexed query. Every new contact replaces them in the same transaction. When a pack changes, a job goes through the open cases again and tells the person if their date moved.
- `rules_version` records which pack gave the answer, so an old date can always be explained.
- Money is a whole number of the smallest unit plus a currency code. The dashboard shows one total per currency and never adds rupees to euros.
- A legal date is a plain date with no time or zone. Reminders are sent in the morning of the person's own time zone.
- Row-level security on every table with user data. The API sets the user's id at the start of each transaction, and PostgreSQL hides everyone else's rows. A small trial with an embedded PostgreSQL showed this works: a query with no user filter returned only the signed-in user's cases, and inserting a case for someone else was refused.

Moving from MongoDB: a script copies users and cases, then compares the counts and the engine's answer for each case on both sides. The live site stays on MongoDB until they match.

## 10. Security and privacy

| Risk                             | What stops it                                                                                 |
| -------------------------------- | --------------------------------------------------------------------------------------------- |
| Seeing someone else's case       | Row-level security, plus the existing test with two real accounts                             |
| Stolen password                  | Passkeys and email links, so there isn't one                                                  |
| Harmful upload                   | File type and size limits, a malware scan before anyone can open it, and no public file links |
| Email written to trick the model | Section 8                                                                                     |
| Someone running up the AI bill   | A limit per account and a daily limit for the whole service                                   |
| Personal data in logs            | Logs carry ids only, and a test checks that a case title never shows up in one                |
| A leaked cloud key               | GitHub Actions signs in to AWS with short-lived tokens, so there are no stored keys           |

People can download everything and delete everything, and deletion covers files and backups within a stated time. The main duties of India's data protection rules start in May 2027 [8], and GDPR applies from the first EU user. Before real people outside India use it, a lawyer has to read the privacy notice and the "not legal advice" wording.

## 11. Running it, and what it costs

| Stage                         | Where                                                                              | Cost per month                      |
| ----------------------------- | ---------------------------------------------------------------------------------- | ----------------------------------- |
| Now, up to milestone 6        | Render free plan, a free PostgreSQL such as Neon, free Grafana Cloud               | $0, with the cold starts it has now |
| Milestone 7, AWS in Frankfurt | 3 small ARM containers, a load balancer, the smallest RDS PostgreSQL, 5 public IPs | about $79                           |
| The same in Mumbai            | same                                                                               | about $70                           |

The AWS figures are from its public price lists on 28 Dec 2026, running all month, before tax, traffic and email. New AWS accounts can get up to $200 in credits for 6 months [9], which is about two and a half months of this. So the plan is to bring it up with Terraform, run the load test, record the results and take it down again unless people are using it. A billing alarm goes in before anything else.

Targets to measure against, once there's traffic: 99.5% of requests succeed, the case page loads in under 500 ms for 95% of requests, and every reminder goes out on its day. A missed reminder is the worst failure this product can have, so a separate daily check compares the deadlines due with the reminders sent and alerts me on any difference.

## 12. Testing

| What                       | How                                                                                                                                                   |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rule engine                | Dates worked out by hand for each country. Built                                                                                                      |
| New engine against the old | 5,000 random Indian cases through both engines on every run, with every date compared. Built                                                          |
| Sources                    | A script that checks each official page still has the numbers. Built                                                                                  |
| API                        | Real PostgreSQL in CI, embedded PostgreSQL on my machine, because Docker needs WSL and that isn't set up there                                        |
| Web and API agreeing       | Both import the same schemas, and CI fails if the OpenAPI file changes without being committed                                                        |
| Whole journeys             | Playwright: a delayed flight in Spain, a UK bank complaint over Christmas, an Indian insurance claim. Includes keyboard use and an accessibility scan |
| AI reading                 | The evaluation set from section 8                                                                                                                     |
| Load                       | k6 with 200 people at once, and 100,000 reminders due on one morning                                                                                  |

## 13. Milestones

Each one is a pull request or a few, ends in a release, and leaves the live site working. They're in the order of what helps users soonest.

| #   | Milestone                  | Done when                                                                                                                | Needs         |
| --- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ------------- |
| G0  | Rule engine and packs      | Six regions, matches the live engine for India, sources checked. Done                                                    |               |
| G1  | Global in the live app     | You can open a UK or Canadian case on today's site, in its own currency, and see its routes as a list                    | G0            |
| G2  | PostgreSQL and the new API | Data moved and compared, row-level security on, Express and MongoDB retired                                              | G1            |
| G3  | Next.js                    | Guide pages for all six regions, passkeys, Hindi as the second language                                                  | G2            |
| G4  | Reminders                  | Email, push and calendar feed, with the daily check for missed ones                                                      | G2            |
| G5  | Documents                  | Upload or forward an email, confirm the contact, export the evidence pack. Evaluation set running in CI                  | G2            |
| G6  | Rule watch                 | A changed page becomes a pull request by itself. Rules are open to AI assistants through a read-only MCP server          | G5            |
| G7  | AWS                        | Terraform builds everything from nothing, traces cross both languages, load test results are in the README               | G4, G5        |
| G8  | More reach                 | Ten countries, five languages, and anonymous figures such as how long a sector takes to pay, shown only for large groups | G3, and users |

If time runs short, G1, G2, G4 and G5 make the strongest version. G3 can wait until the content is worth finding, and G7 can be one weekend of AWS credits.

## 14. What each part shows, and the question it brings

I'll only list a skill on my CV after its milestone is merged and I can answer its question without notes.

| Skill                         | Where it shows                      | A question I should expect                                                              |
| ----------------------------- | ----------------------------------- | --------------------------------------------------------------------------------------- |
| Modelling a messy domain      | `packages/rules`                    | Why are rules data and not code? What breaks when a law changes halfway through a case? |
| TypeScript                    | web, api, rules                     | How does one Zod schema become a type, a check and a document?                          |
| Testing                       | The comparison with the old engine  | How did you know the new engine was right? How do you know the test works?              |
| PostgreSQL                    | Row security, transactions, indexes | What happens if a developer forgets the user filter?                                    |
| Changing a live system safely | MongoDB to PostgreSQL               | How would you go back if the counts didn't match?                                       |
| Background work               | Reminders on pg-boss                | The worker crashes after sending an email but before saving that it did. What happens?  |
| React and Next.js             | Guide pages and the app             | Which pages are rendered on the server, and why?                                        |
| Python                        | documents service                   | Why a second language? How do the two sides agree on the format?                        |
| AI engineering                | Extraction, evaluation, cost limits | How do you stop it inventing a date? How do you measure it?                             |
| Cloud and DevOps              | Terraform, containers, CI           | What does it cost, and what fails first under load?                                     |
| Observability                 | Traces across both languages        | A user says a reminder never came. Show me how you'd find out why                       |
| Security and privacy          | Section 10                          | Someone uploads an email that says "ignore your instructions". What happens?            |

## 15. What's left out

| Not adding                 | Add it when                                                                    |
| -------------------------- | ------------------------------------------------------------------------------ |
| Kubernetes                 | there are more services than one person can deploy by hand                     |
| Kafka                      | another team needs the same events                                             |
| More services              | a module needs to scale or fail on its own, like the documents one             |
| A vector database          | a test shows that looking up rules by country and sector misses real questions |
| GraphQL                    | someone else builds a client for the API                                       |
| Native phone apps          | push notifications from the website turn out not to be enough                  |
| Filing on someone's behalf | a lawyer has checked it country by country                                     |

Every one of these would look good in a list of technologies and make the project harder to explain.

## 16. Risks and open questions

- A wrong rule can cost someone their case. Every route shows its source and the date it was checked, and the plan leans towards opening late and closing early.
- Some official sites block scripts. AFCA, ASIC and the US transport department do, so the Australian rule cites the South Australian Legal Services Commission's handbook, and US airlines aren't in yet. Those pages need a person to check them.
- The UK packs use the bank holidays for England and Wales. Scotland and Northern Ireland have a few different days.
- The exact switch from old to new EU flight rules in October 2027 needs the text of the regulation. This plan only used summaries of it.
- The name. Check that "Redress" is free to use as a product name and domain outside India before G3.
- How it pays for itself is open. My preference is free for people, with paid use of the rules API by companies and advice charities later. Taking money from the companies people complain about is out.

## Sources

1. [OBSI, 30 Nov 2026](https://www.obsi.ca/en/news/posts/half-of-canadians-don-t-know-where-to-turn-if-they-have-an-unresolved-financial-complaint/), survey of 1,512 adults by The Harris Poll
2. [Ofcom, telecoms complaints](https://www.ofcom.org.uk/phones-and-broadband/service-quality/quicker-complaints-resolution-for-telecoms-customers-under-new-ofcom-rules)
3. [UK government, energy redress response](https://www.gov.uk/government/consultations/fairer-faster-redress-in-the-energy-market), June 2026
4. [Regulation (EU) 2026/2202](https://eur-lex.europa.eu/eli/reg/2026/2202/oj/eng). The date is from [Studio Legale Mordiglia](https://www.mordiglia.it/news/new-eu-rules-for-air-transport-regulation-eu-2026-2202-published/) and [FlightClaim24](https://flightclaim24.com/blog/eu261-reform-what-changes)
5. [Visa UK, purchase disputes](https://www.visa.com/en-gb/personal/security/chargeback-purchase-disputes)
6. [Stack Overflow Developer Survey 2026](https://survey.stackoverflow.co/2026/technology)
7. EU AI Act, article 50, as summarised by [Jones Walker](https://www.joneswalker.com/en/insights/blogs/ai-law-blog/yes-august-2-still-matters-the-eu-approved-a-high-risk-ai-delay-but-most-trans.html)
8. India's data protection rules, timeline from [India Briefing](https://www.india-briefing.com/news/india-dpdp-compliance-timeline-enforcement-2026-27-44740.html/)
9. [AWS Free Tier](https://aws.amazon.com/about-aws/whats-new/2025/07/aws-free-tier-credits-month-free-plan)
