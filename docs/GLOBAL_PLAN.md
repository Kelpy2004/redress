# Redress global: plan and architecture

Written on 28 Dec 2026 and updated on 29 Dec. Three parts are built: the rules with their prover and drafting code in `packages/rules`, the encrypted case files in `packages/casefile`, and the web app with its API in `apps`. [apps/README.md](../apps/README.md) says how to try it. No AI model has been run on the drafting code yet. The reminders, reading letters and AWS are planned. The live app still runs the code described in [PLAN.md](PLAN.md).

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

Two kinds of product already exist. [Resolver](https://www.resolver.co.uk/service_types/resolver-complaints) walks people through complaints about UK businesses. AI agents like Pine contact the company for you. The research for this plan didn't find one that covers several countries and shows the rule, its source and the exact last day.

So Redress makes three promises: the date is right, the reminder arrives, and nobody else reads your complaint. Section 5 is about keeping them.

## 3. What the global version does

| Today                                      | Global version                                                                                                   |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| Five Indian sectors, one fixed ladder      | Pick your country, the company's country and the sector. You see every route open to you, including cross-border |
| Rules checked by hand on 12 Dec 2026       | Rules proved against every possible date, and official pages watched for changes                                 |
| You open the app to see deadlines          | Email and push reminders that still go out when a machine dies                                                   |
| The server can read every case             | Case files are encrypted on your device. The server stores them and can't open them                              |
| Needs a connection                         | Works offline and syncs between your phone and laptop                                                            |
| You type each contact                      | Pick a letter or email to have it read. You confirm the result before it's saved                                 |
| A printed case file with reference numbers | An evidence pack: the timeline, an index and the documents themselves in one PDF                                 |
| Nothing public except the home page        | A free guide page per country and sector, made from the same rules, so people find Redress by searching          |

It still won't file for you, give legal advice or publish reviews of companies.

## 4. Countries

These are in `packages/rules/packs`. Each number comes from the linked page, and `npm run check-sources -w @redress/rules` checks that the page still has it. It can't read PDFs, so the Indian e-commerce rule has to be checked by hand.

| Region    | Route                                     | Opens                                                                         | Closes                                                                                        | Source                                                                                                                                                                           |
| --------- | ----------------------------------------- | ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| UK        | Financial Ombudsman, banks and insurance  | Final response, or 8 weeks                                                    | 6 months from the final response. You must complain to the firm within 6 years of the problem | [Financial Ombudsman](https://www.financial-ombudsman.org.uk/consumers/complaints-can-help/expect/time-limits)                                                                   |
| UK        | Financial Ombudsman, payments             | Final response, or 15 business days                                           | same                                                                                          | [FCA](https://www.fca.org.uk/consumers/how-complain)                                                                                                                             |
| UK        | Communications Ombudsman or CISAS         | Deadlock letter, or 6 weeks (8 weeks for complaints made before 8 April 2026) | 12 months from the letter                                                                     | [Communications Ombudsman](https://www.commsombudsman.org/faqs)                                                                                                                  |
| UK        | Energy Ombudsman                          | Deadlock letter, or 8 weeks                                                   | 12 months from the letter                                                                     | [Energy Ombudsman](https://www.energyombudsman.org/faqs)                                                                                                                         |
| UK        | AviationADR or CEDR                       | Final response, or 8 weeks                                                    | 12 months from the final response                                                             | [Civil Aviation Authority](https://www.caa.co.uk/air-passengers/travel-problems-and-rights/travel-complaints/alternative-dispute-resolution/)                                    |
| EU        | Flight enforcement body                   | Airline's reply, or 2 months                                                  | "Reasonable" time, no fixed limit                                                             | [Your Europe](https://europa.eu/youreurope/citizens/travel/passenger-rights/air/index_en.htm)                                                                                    |
| EU        | European Consumer Centre                  | Any time, if the seller is in another member country, Iceland or Norway       | None stated                                                                                   | [European Commission](https://commission.europa.eu/topics/consumers/consumer-rights-and-complaints/resolve-your-consumer-complaint/european-consumer-centres-network-ecc-net_en) |
| Canada    | OBSI, banks                               | Final response, or after 56 days                                              | 180 days from the final response                                                              | [OBSI](https://obsi.ca/en/how-we-work/faqs/)                                                                                                                                     |
| Australia | AFCA                                      | Firm's response, or 30 days                                                   | 2 years from the response or 6 years from finding out, whichever is first                     | [Law Handbook SA](https://www.lawhandbook.sa.gov.au/ch09s04.php)                                                                                                                 |
| Australia | Telecommunications Ombudsman              | Any time, faster if you complain to the provider first                        | Not confirmed                                                                                 | [TIO](https://www.tio.com.au/make-a-complaint)                                                                                                                                   |
| US        | Consumer Financial Protection Bureau      | Any time                                                                      | None stated                                                                                   | [CFPB](https://www.consumerfinance.gov/complaint/process/)                                                                                                                       |
| India     | The five sector routes and the commission | Same as the live app                                                          | Same as the live app                                                                          | [PLAN.md](PLAN.md#5-escalation-rules)                                                                                                                                            |

Next in line, once each has an official source that can be read: US airlines and phone companies, UK small claims, Singapore, Ireland, New Zealand and the UAE.

## 5. The three hard parts

Most of an app like this is forms and lists, and that side stays ordinary on purpose. The difficult work goes where a mistake costs someone their case.

### 5.1 Proving the rules right

A test checks the dates someone thought of. A solver checks all of them. `packages/rules/src/prover.ts` turns a rule into equations over unknown dates, with real calendar arithmetic: month ends, leap years, weekends and bank holidays. Then it asks the Z3 theorem prover for a case that breaks a promise. Z3 either gives one, with dates, or proves that there isn't one between 2001 and 2060.

It found a real mistake on its first run. The UK bank rule said the route closes 6 years after the problem. The solver came back with a person who had complained to the bank in time, and whose route had closed while the bank was still using its 8 weeks. The ombudsman's page says the 6 years are for complaining to the business [5], and a published decision says a complaint made in time counts if there's a record of it [6]. The rule is fixed. A test now proves that nobody who complains in time gets shut out, in any pack except Australia's. There the 6 years seem to run until the ombudsman has the complaint, so the note tells people not to wait.

The prover also compares two versions of a rule. It has already proved that the UK's planned cut from 8 weeks to 6 for energy leaves nobody waiting longer or with less time to file.

Given a route's official page, an AI model drafts the new rule. Code then checks the draft, and the solver finds one person for each way the dates change, or proves there's nobody. For the UK telecoms change it finds someone who complained on 8 April 2026, whose route opens on 20 May and not on 3 June. A person approves the change from those examples and the source page.

Testing the comparison turned up a serious bug in it. It treated any reply as a final response, so a rule that stopped accepting ordinary replies came back as affecting nobody. It now asks about no reply, an ordinary reply and a final response separately, and it knows a written complaint can come later than the first one.

What the checks can't do:

- They caught 9 of 14 wrong drafts written for the tests. A real number from the page used in the wrong place gets through, so a person still has to read the page.
- They can't tell when the model wrongly says nothing changed. The benchmark measures that, with four rules that are out of date or were wrong and twelve that are still right.

A trial of the benchmark, with a small script in place of the model, showed that looking for the old wording isn't a good enough trigger. All four pages still have the old rule's numbers somewhere. The telecoms page says providers had 8 weeks before April, and the Australian page gives 45 days for a different kind of complaint. So the weekly job asks the model about every page whose text changed.

That job is a GitHub workflow. It keeps a hash of each sentence, never the page's text, and compares them every Monday. When a page changes it opens a pull request that touches only that route's rules, or an issue when there's nothing to propose. The part that can write to the repository runs separately and never gets the AI key. It has run in a throwaway copy of the repository with the script standing in for the model, and not on GitHub yet.

Still to do: the first benchmark results from a real model, and running the benchmark in CI.

AWS checks its access policies this way with a language called Cedar [7]. For law, the closest work is Catala, a programming language from Inria [8], and a 2026 paper that compares several AI-written versions of the same law with a solver to find edge cases [9].

### 5.2 Reminders that survive a dead machine

A reminder that never arrives is the worst failure this product can have. The hard case is a crash halfway through: the email has gone out, but the machine died before it wrote that down.

A small throwaway simulator ran three designs with crashes at random points, 200,000 reminders each:

| Design                                          | Never sent | Sent twice |
| ----------------------------------------------- | ---------- | ---------- |
| Mark it as sent, then send it                   | 19,517     | 0          |
| Send it, then mark it as sent                   | 0          | 19,601     |
| Send it with a key the email provider remembers | 0          | 0          |

The third one is the design, with a limit the simulator didn't have: providers forget the key, after 24 hours at Resend [10]. So the real promise is that a reminder is never lost, and could arrive twice only after an outage longer than that.

That covers one machine restarting. To survive losing one for good, the service runs on three, in different data centres, and they agree on every change through the Raft consensus algorithm. Any one of them can die and nothing is lost. It's written in Rust, because it has to run for months in little memory without pausing.

Consensus code is easy to get nearly right, so the testing matters more than the code. Time, network and disk are all replaced by simulated ones driven by a single random seed. A run can drop messages, split the network, stop a disk and jump the clock, and a failing seed replays exactly the same way every time. FoundationDB and TigerBeetle are tested like this, and S2 has written up how to do it in Rust [11]. After every step the simulator checks that no reminder is lost, that no two machines disagree about a saved one, and that a due reminder goes out once most of the machines can talk to each other.

A company would use an existing library such as openraft, and one PostgreSQL database would carry this load for years. I want to write it to understand how it works. The service has a small interface, so the live app can use a simple version until this one has earned its place.

### 5.3 Case files the server can't read

A case file holds bank letters, medical claims and account numbers, so the server shouldn't be able to read it.

Each case is encrypted on the person's device. The server keeps encrypted changes and files, and passes them between that person's devices. Phone and laptop can both be offline, both add a contact, and both end up with the same case, because the file is a CRDT, a data structure that merges edits without a server deciding who wins.

This is built in `packages/casefile`, with Automerge for merging and Web Crypto, the encryption built into browsers. The hard part was the keys:

- A new device has to get the key without trusting the server. Its id is a hash of its public keys, and you type that id from its own screen. A server that swapped in its own keys would have a different id. Passkeys can carry a key too, through an extension called PRF, but support still varies by browser and system [12], so they aren't used.
- Losing every device and the recovery code means losing the file. The app says so before the first case is saved, and asks for the end of the code to make sure it was written down.
- Sharing a case with a relative or an advice charity locks the case key for their device. Every change of access starts a new key, so someone who's removed can't read what comes after. They keep what they've already seen.
- The list of who has access is a signed log, and each entry holds the hash of the one before it. So the server can't add a device, or undo a removal without being noticed.
- The server can't search cases, fix a broken one or work out a date. The rule engine runs on the device instead.

Sync code is like consensus code, easy to get nearly right. So it's tested the way 5.2 describes: a simulator runs several devices with one random seed, crashes them at any point, loses messages and lets the server lie. It found a real bug in run 114. Two quick edits could both disappear if the app closed at the wrong moment. The seed replays it, and the fix has its own test.

[The package's README](../packages/casefile/README.md) lists what the server can still see and the limits that are known.

The reminder service gets a date, a route and where to send the message. It knows the route so people can be told when that rule changes. It never gets the company, the amount or what happened.

## 6. Technology

Each choice had to pass three tests. Does the product need it? Do employers ask for it? Can I explain it in an interview? The Raft service is the one exception to the first test, and section 5.2 says why.

| Part                    | Choice                                              | Why this one                                                                                                                                               | Turned down                                                                                            |
| ----------------------- | --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| App, API, rules         | TypeScript 7, strict                                | One set of types from the rules to the screen, and the same engine runs on the device and in tests                                                         | Rust compiled for the browser. Date rules don't need the speed                                         |
| Proofs                  | Z3                                                  | It handles whole-number arithmetic well, returns real examples, and runs in Node with nothing to install                                                   | Lean. It can prove more, but a person writes the proofs, and nobody would do that for each rule change |
| Reminder service        | Rust with Tokio, tested with Turmoil and Stateright | No pauses, small memory, and the best tools for simulating a network. Stateright tries every order of events in small cases, Turmoil runs long random ones | Go. Simpler, with weaker support for this kind of testing                                              |
| Sync and encryption     | Automerge and the browser's Web Crypto              | Merging is solved and well tested there, and no encryption code is written by hand                                                                         | A server that merges edits. It would have to read them                                                 |
| AI and its measurements | Python 3.12 with FastAPI                            | The best libraries for PDFs, email and evaluation are in Python. Drafting rules stays in TypeScript, next to the prover and the pack format                | Doing it in TypeScript, with weaker tools for evaluation                                               |
| Web                     | Next.js 16 with React 19                            | Guide pages are written as HTML at build time for search engines. The app itself runs on the device                                                        | Vite only. Fine for the app, wrong for public pages in several languages                               |
| API                     | Fastify 5, Zod                                      | Close to the Express code I have, and one schema validates and types a request                                                                             | NestJS. Common in job ads, but built for bigger teams                                                  |
| Database                | PostgreSQL with plain SQL                           | Row-level security keeps people apart inside the database, and there are five tables and about ten queries, too few to need an ORM                         | MongoDB. It suited one document per case, and the server no longer has that document                   |
| Sign-in                 | None. Each device signs its requests                | The device already has a key for its case files. No accounts, passwords or sessions means nothing to leak or reset                                         | Better Auth with passkeys. Reminders will need an email address, and that can live in their service    |
| Infrastructure          | Docker, Terraform, AWS, OpenTelemetry               | The same setup can be built from nothing in a second region, and one trace crosses three languages                                                         | Kubernetes. A few small programs don't need it                                                         |

In Stack Overflow's 2026 survey, PostgreSQL was used by 57.9% of respondents against 19.0% for MongoDB, Python by 58.0% and TypeScript by 43.8% [13].

Windows Smart App Control blocks freshly compiled programs on my machine, so the Rust work happens in GitHub Codespaces, which gives 120 free core hours a month [14], or in WSL if I set it up.

## 7. Architecture

```mermaid
flowchart TB
  subgraph device[Person's device]
    app[web: Next.js, exported as files<br/>guide pages, cases, evidence pack]
    engine[[packages/rules<br/>engine and country packs]]
    local[(encrypted case files)]
  end

  subgraph region[One region]
    api[api: Fastify<br/>serves the app, passes on signed logs]
    db[(PostgreSQL<br/>access logs, encrypted edits)]
    files[(S3<br/>encrypted files)]
    docs[documents: Python<br/>reads one letter, keeps nothing]
    subgraph raft[reminders: Rust]
      r1[node 1]
      r2[node 2]
      r3[node 3]
    end
  end

  llm[Hosted AI model]
  send[Email and push]

  app --- engine
  app --- local
  app <-->|encrypted edits| api
  app -->|encrypted files| files
  app -->|a letter the person picked| docs
  app -->|date and route| r1
  api --> db
  docs --> llm
  r1 <--> r2
  r2 <--> r3
  r1 <--> r3
  r1 --> send
```

How a change in the law reaches people:

```mermaid
sequenceDiagram
  participant S as Official page
  participant C as Weekly check
  participant M as AI model
  participant Z as Prover
  participant H as Reviewer
  participant R as reminders
  participant P as Person
  C->>S: is the text the same as last week?
  S-->>C: no, it changed
  C->>M: old rule and new page
  M-->>C: draft rule, with the sentences it came from
  C->>C: is each sentence on the page, and each number in one?
  C->>Z: compare the old and new rule
  Z-->>C: who waits longer, who loses time, with dates
  C->>H: pull request with the page, the draft and the examples
  H->>R: merged, this route changed
  R->>P: a rule in one of your cases changed
  P->>R: the device works out new dates and sends them
```

The repository becomes:

```
apps/
  web/            Next.js: guide pages, and the app that runs on the device. Built
  api/            Fastify: serves the app, stores and passes on encrypted cases. Built
services/
  reminders/      Rust: Raft, timers, the simulator
  documents/      Python: reading letters and its benchmark
packages/
  rules/          engine, country packs, prover, source check, rule drafting. Built
  casefile/       Automerge document, access log, encryption, sync, simulator. Built
infra/            Terraform
docs/
```

Each case has a home region, and its encrypted files and reminders stay there. A region is a full copy of the setup. The first one is in the EU, because GDPR has strict rules on moving data out. India comes when there are enough users there.

## 8. Rule packs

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

The engine takes the facts of a case and a date, and gives back every route with its state, opening day, last day and the facts it still needs.

The decisions in it that matter most:

- An ordinary "no" from customer support doesn't open a UK ombudsman early. Only a final response or deadlock letter does. If Redress got this wrong, people would file too soon and be turned away.
- When two official pages disagree, the pack uses the later opening date. The Financial Ombudsman says 15 days for payments and the FCA says 15 business days, so it's 15 business days.
- When two limits apply, the earlier one wins. A limit can also be stopped by complaining to the company in time.
- If the company sends more emails after its final response, the filing window still runs from the first one.

Changing a rule is a pull request on the YAML file. Someone who knows consumer law but doesn't code can do that.

## 9. Where AI is used, and where it isn't

| Job                                           | Who does it                                                           |
| --------------------------------------------- | --------------------------------------------------------------------- |
| Working out a date or whether a route is open | The rule engine. Never the model                                      |
| Drafting a rule when a page changes           | The model drafts, code checks, the prover compares, a person approves |
| Reading an email or a letter                  | The model proposes, the person confirms                               |
| Drafting the complaint                        | A template on the device, filled with confirmed facts                 |

Reading a letter means sending it out, which breaks the promise in 5.3 for that one document. So it's off by default, the app asks each time, card and account numbers are masked on the device first, and nothing is stored. Someone who says no can still type the contact in.

- Every field comes with the sentence it was taken from. Code checks that the sentence is in the document, and drops the field if it isn't.
- A letter can contain text written to trick a model. The model has no tools, sees one document, and its output has to fit a fixed schema. The worst a bad letter can do is propose a wrong contact, which the person sees before saving.
- People are told when they're reading AI-written text. The EU AI Act's transparency duties have applied since 2 August 2026 [15].

It's measured before it ships, on made-up letters in several languages with the right answers written by hand. CI fails if accuracy drops, or if one invented date gets through.

A typical email is about 3,000 tokens in and 500 out. At list prices on 28 Dec 2026, that's about $0.0006 on a small hosted model and $0.011 on a mid-size one. Each account gets a monthly limit.

## 10. What the server stores

```mermaid
erDiagram
  CASE ||--|{ ENTRY : "access log"
  CASE ||--o{ CHANGE : "encrypted edits"
  CASE ||--|{ MEMBER : "opened by"
  CARD ||--o{ MEMBER : "keys of"
  CARD {
    text device_id "hash of the two keys"
    text signing
    text sealing
  }
  MEMBER {
    text case_id
    text device_id
    int removed_at
  }
  ENTRY {
    text case_id
    int position
    text text "who was added or removed"
    text signature
  }
  CHANGE {
    text case_id
    int position
    text text "encrypted"
    text signature
  }
```

There's no table of people. The server knows devices and which cases they open, and nothing about who holds them. Files like photos of letters will get their own table when they're added.

- The reminder service has its own storage: an id, a route, a date, a time zone and an address to send to.
- A legal date is a plain date with no time or zone. Reminders go out in the morning of the person's own time zone.
- Money is a whole number of the smallest unit plus a currency code. The case desk shows one total per currency and never adds rupees to euros.
- Row-level security is on for every table. The tests run queries with no filter, and they only return rows from cases the device belongs to.

Moving from MongoDB: the server can't encrypt old cases with a key it must not have. So the device does it the next time each person signs in, checks that the engine gives the same dates before and after, and only then deletes the old copy.

## 11. Security and privacy

| Risk                                | What stops it                                                                                                                                                                                             |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The whole database leaks            | Case files are encrypted with keys the server never had. Once reminders exist, email addresses, routes and dates would be exposed                                                                         |
| Seeing someone else's case          | The key, then row-level security, plus a test with two real accounts                                                                                                                                      |
| The server sends a harmful app      | The real weak point of encryption in a browser. Each page only runs its own scripts, and can only fetch from its own server. That stops code from elsewhere, and not a server that sends a different page |
| Stolen password                     | There isn't one. The keys stay on the device, and the browser won't hand them to a script                                                                                                                 |
| A stolen or shared computer         | Any linked device can remove it from every case. A computer can also be erased from its own screen                                                                                                        |
| A letter written to trick the model | Section 9                                                                                                                                                                                                 |
| Personal data in logs               | Logs carry ids only                                                                                                                                                                                       |
| A leaked cloud key                  | GitHub Actions signs in to AWS with short-lived tokens, so there are no stored keys                                                                                                                       |

The encryption design needs a review by someone who does this for a living before real people rely on it. A lawyer has to read the privacy notice and the "not legal advice" wording. The main duties of India's data protection rules start in May 2027 [16], and GDPR applies from the first EU user.

## 12. Running it, and what it costs

| Stage                | Where                                                                              | Cost per month                          |
| -------------------- | ---------------------------------------------------------------------------------- | --------------------------------------- |
| Up to milestone 7    | Render free plan, a free PostgreSQL such as Neon, one reminder node                | $0 while the free plans cover it        |
| Milestone 8, on AWS  | 3 small ARM containers, a load balancer, the smallest RDS PostgreSQL, 5 public IPs | about $79 in Frankfurt or $70 in Mumbai |
| Three reminder nodes | The smallest ARM virtual machines, one per data centre                             | not priced yet                          |

A free plan that sleeps can't send reminders on time, so a scheduled job has to wake the service each morning until it moves.

The AWS figures are from its public price lists on 28 Dec 2026, before tax, traffic and email. New accounts can get up to $200 in credits for 6 months [17]. The plan is to bring it up with Terraform, run the failure and load tests, record the results and take it down unless people are using it. A billing alarm goes in first.

## 13. Testing

| What                       | How                                                                                                                 |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Rule engine                | Dates worked out by hand for each country. Built                                                                    |
| New engine against the old | 5,000 random Indian cases through both on every run. Built                                                          |
| Every possible date        | The proofs in 5.1. Built                                                                                            |
| The prover itself          | 150 random cases on every run, where its dates have to match the engine's. Built                                    |
| Sources                    | A script that checks each official page still has the numbers. Built                                                |
| Reminder service           | The simulator, thousands of seeds on every pull request and more overnight. A failing seed becomes a permanent test |
| Sync                       | A simulator with crashes, lost messages and a server that lies. Every device must end with the same case. Built     |
| Encryption                 | A test that searches everything the server stores for the text of a case. Built                                     |
| AI                         | The benchmark for rule drafts, built but not run on a model yet. Then the letters in section 9                      |
| Whole journeys             | Playwright with several browsers as separate devices: linking, sharing, recovery, no connection, two tabs. Built    |
| Accessibility              | Automated checks on every kind of page, and nothing cut off at 320 pixels wide. Built                               |

The proofs have limits. They cover 2001 to 2060, they use one reading of each rule, and the random comparison with the engine is a check and not a proof.

## 14. Milestones

Each one ends in a release and leaves the live site working.

| #   | Milestone              | Done when                                                                                                                                                                               | Needs |
| --- | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| 0   | Engine and packs       | Six regions, matches the live engine for India. Done                                                                                                                                    |       |
| 1   | Prover                 | Every pack proved free of lockouts or listed with a warning. Two versions of a rule can be compared. Done                                                                               | 0     |
| 2   | Global in the live app | You can open a UK or Canadian case on today's site, in its own currency, and see its routes                                                                                             | 0     |
| 3   | Rule drafting          | The April 2026 UK telecoms change is drafted from the page, compared by the prover and opened as a pull request. The benchmark runs in CI. The drafting, checks and benchmark are built | 1     |
| 4   | Reminders, one node    | The Rust service sends the live app's reminders. The simulator crashes it at every step and loses nothing                                                                               | 2     |
| 5   | Reminders, three nodes | Raft passes a million simulated runs. With three real processes in CI, killing any one while reminders are due loses none                                                               | 4     |
| 6   | Encrypted case files   | Two devices, offline edits, recovery code, sharing. Old cases moved. Someone from outside has reviewed the design. The first four are built                                             | 2     |
| 7   | Guide pages, letters   | Public pages for all six regions, Hindi as the second language, reading a letter with consent. The pages are built, in English                                                          | 3, 6  |
| 8   | AWS                    | Terraform builds everything from nothing. The load and failure results are in the README                                                                                                | 5, 6  |

Milestones 3, 4 and 6 don't depend on each other, so any one of them can come first. If there's only time for two after milestone 2, I'd do 3 and 5, one AI project and one distributed system. Milestone 5 needs 4 first.

This is a lot for one person. Two of the hard parts finished and explained well are worth more than three half done.

## 15. What each part shows, and what to learn first

I'll only list a skill on my CV after its milestone is merged and I can answer its question without notes.

| Skill                    | Where it shows             | A question I should expect                                            | Learn first                                                                    |
| ------------------------ | -------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Formal methods           | The prover                 | What does "unsat" prove, and what doesn't it prove?                   | The Z3 guide, then rewrite `isBefore` and the month arithmetic without looking |
| Modelling a messy domain | Rule packs                 | What happens when a law changes halfway through a case?               | The packs and their sources                                                    |
| AI engineering           | Rule drafting, benchmark   | How do you know the draft is right when the model sounds sure?        | Precision, recall and how test sets leak                                       |
| Rust                     | Reminder service           | Who owns this value, and why does this compile?                       | The Rust book, then a small timer without networking                           |
| Distributed systems      | Raft                       | The leader sends an email and dies. Walk me through what happens next | The Raft paper, and the labs of MIT's distributed systems course               |
| Testing at depth         | The simulator              | How do you find a bug that happens once in a million runs?            | How FoundationDB and TigerBeetle test                                          |
| Applied cryptography     | Case files                 | What can the server still learn? How do you take back access?         | Key wrapping, nonces, and what a passkey really signs                          |
| Offline sync             | Automerge                  | Two devices change the same field offline. Who wins?                  | How CRDTs merge lists and fields                                               |
| PostgreSQL               | Row security, transactions | What happens if a developer forgets the user filter?                  | Isolation levels and query plans                                               |
| Cloud and DevOps         | Terraform, AWS, tracing    | What does it cost, and what fails first?                              | One small service built and destroyed by hand                                  |

## 16. What's left out

| Not adding                 | Add it when                                                                    |
| -------------------------- | ------------------------------------------------------------------------------ |
| Kubernetes                 | there are more services than one person can deploy by hand                     |
| Kafka                      | several services need the same stream of events                                |
| A blockchain               | never. Nothing here needs strangers to agree without a server                  |
| A vector database          | a test shows that looking up rules by country and sector misses real questions |
| Training a model           | the benchmark shows hosted models can't draft rules well enough                |
| Native phone apps          | push notifications from the website turn out not to be enough                  |
| Filing on someone's behalf | a lawyer has checked it country by country                                     |

## 17. Risks and open questions

- The encrypted case files have known limits, listed in their README. The two that matter most: the server can hold back the newest edits for a while, and there's no answer yet for restoring it from an old backup.
- There's no limit on how many cases a device can create. The API needs one before it goes on the internet.
- A wrong rule can cost someone their case. The prover checks that a rule makes sense. It can't check that the rule says what the law says, so a person still reads the source.
- The UK bank rule closes 6 years after the problem if you hadn't complained by then. The other limit, 3 years from finding out, is only in the note. The engine should ask for that date.
- Some official sites block scripts. AFCA, ASIC and the US transport department do, so the Australian rule cites the South Australian Legal Services Commission's handbook, and US airlines aren't in yet.
- The UK packs use the bank holidays for England and Wales. Scotland and Northern Ireland have a few different days.
- The exact switch to the new EU flight rules in October 2027 needs the text of the regulation. This plan only used summaries of it.
- Encryption takes away password resets, which will cost some people their case files. If early users find that worse than the server being able to read them, 5.3 has to change.
- Check that "Redress" is free to use as a product name and domain outside India before the guide pages go up.
- How it pays for itself is open. My preference is free for people, with paid use of the rules by companies and advice charities later. Taking money from the companies people complain about is out.

## Sources

1. [OBSI, 30 Nov 2026](https://www.obsi.ca/en/news/posts/half-of-canadians-don-t-know-where-to-turn-if-they-have-an-unresolved-financial-complaint/), survey of 1,512 adults by The Harris Poll
2. [Ofcom, telecoms complaints](https://www.ofcom.org.uk/phones-and-broadband/service-quality/quicker-complaints-resolution-for-telecoms-customers-under-new-ofcom-rules)
3. [UK government, energy redress response](https://www.gov.uk/government/consultations/fairer-faster-redress-in-the-energy-market), June 2026
4. [Regulation (EU) 2026/2202](https://eur-lex.europa.eu/eli/reg/2026/2202/oj/eng). The date is from [Studio Legale Mordiglia](https://www.mordiglia.it/news/new-eu-rules-for-air-transport-regulation-eu-2026-2202-published/) and [FlightClaim24](https://flightclaim24.com/blog/eu261-reform-what-changes)
5. [Financial Ombudsman, time limits](https://www.financial-ombudsman.org.uk/consumers/complaints-can-help/expect/time-limits)
6. [Financial Ombudsman decision DRN-5611612](https://www.financial-ombudsman.org.uk/decision/DRN-5611612.pdf), which summarises FCA rule DISP 2.8.2
7. [AWS, Cedar Analysis](https://aws.amazon.com/blogs/opensource/introducing-cedar-analysis-open-source-tools-for-verifying-authorization-policies)
8. [Catala](https://github.com/catalalang/catala)
9. [arXiv 2605.25186](https://arxiv.org/abs/2605.25186), May 2026
10. [Resend, idempotency keys](https://resend.com/docs/dashboard/emails/idempotency-keys)
11. [S2, deterministic simulation testing for async Rust](https://s2.dev/blog/dst)
12. [Corbado, passkeys and PRF](https://www.corbado.com/blog/passkeys-prf-webauthn)
13. [Stack Overflow Developer Survey 2026](https://survey.stackoverflow.co/2026/technology)
14. [GitHub, Codespaces billing](https://docs.github.com/en/billing/concepts/product-billing/github-codespaces)
15. EU AI Act, article 50, as summarised by [Jones Walker](https://www.joneswalker.com/en/insights/blogs/ai-law-blog/yes-august-2-still-matters-the-eu-approved-a-high-risk-ai-delay-but-most-trans.html)
16. India's data protection rules, timeline from [India Briefing](https://www.india-briefing.com/news/india-dpdp-compliance-timeline-enforcement-2026-27-44740.html/)
17. [AWS Free Tier](https://aws.amazon.com/about-aws/whats-new/2025/07/aws-free-tier-credits-month-free-plan)
