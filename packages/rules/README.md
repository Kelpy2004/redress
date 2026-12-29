# Rules

Works out which complaint routes are open to someone, when each one opens and the last day to use it. The rules for each country are in `packs/`, one YAML file per region.

```ts
import { routesFor } from '@redress/rules'
import { packs } from '@redress/rules/packs'

routesFor({ country: 'GB', sector: 'telecom', complaint: '2026-12-01' }, '2026-12-28', packs)
// [{ id: 'gb-telecom-adr', state: 'waiting', opens: '2027-01-12', closes: null, needs: [], ... }]
```

It needs Node 26, which has the `Temporal` date API and runs TypeScript files directly. The engine itself also runs in a browser. `packs` reads the YAML files, so a page has to get them from its build.

## Proofs

`src/prover.ts` turns a rule into equations over unknown dates and asks the Z3 solver for a case that breaks a promise. `test/proofs.test.ts` uses it for two questions:

- Can someone who complained in time be shut out before the route opens?
- Whose dates change with a new version of a rule? It asks separately about opening later, opening sooner, closing sooner and closing later.

An answer of `null` means no such case exists between 2001 and 2060. Anything else is an example with dates. The solver checks that a rule makes sense, and a person still has to check that it matches the law.

## Draft a rule from its page

```
npm run draft-rule -w @redress/rules -- gb-telecom-adr
```

This reads the route's official page and asks an AI model whether the rule still matches it. It prints a report and never changes a pack. You need the address, name and key of a model, so copy `.env.example` to `.env` in this folder and fill it in.

Code checks every draft before the report, and sends the problems back to the model. It gets three tries.

- Each quote has to be on the page, and each new number or start date has to be inside a quote.
- Versions have to be in date order, and a new one has to change someone's dates.
- Nobody who complained in time can be newly shut out.
- "Nothing changed" is refused when the old wording is gone from the page.

For a draft with a new rule, the report has the rule, the quotes, and one person for each way the dates change, or "nobody" when the solver has proved it.

`test/draft.test.ts` runs 14 wrong drafts through the checks. They catch 9. The 5 they miss use a real number from the page in the wrong place, leave something out, or say that nothing changed. Read the page before you approve a draft.

## Watch the pages

```
npm run watch-pages -w @redress/rules
```

This compares each official page with `fingerprints.json`, which holds a short hash of every sentence. A page that changed goes through the same drafting and checks, and a draft that passes is written into its pack. The report lists the new sentences that have a period or a date in them, even when the model says nothing changed.

`.github/workflows/watch-pages.yml` runs it every Monday and opens a pull request, or an issue when there's no change to propose. The reviewer updates `mentions` and `checkedOn` by hand.

## Benchmark

```
npm run benchmark -w @redress/rules
```

A wrong "nothing changed" is the worst miss, because there's no draft for anyone to read. Only a test with known answers can measure it. The benchmark gives the model four rules that are out of date or were wrong (`src/past-rules.yaml`) and twelve that are still right, each with today's page. The answer it should reach is the current pack.

Each result is right, right but refused by a check, wrong and caught, or wrong and missed. The command fails if any are missed. Sixteen cases are too few for a percentage to mean much, so read the rows. No model has been run on it yet.

## Add a country

1. Copy a file in `packs/` and change it. `src/packs.ts` describes every field.
2. Take each number from an official page. Put the page in `source.url` and the exact wording in `source.mentions`.
3. Add a test to `test/routes.test.ts` with dates you worked out by hand.
4. Run the three commands below.

| Command                                   | What it does                                                        |
| ----------------------------------------- | ------------------------------------------------------------------- |
| `npm test -w @redress/rules`              | engine tests, proofs, and the comparison with the live app's engine |
| `npm run typecheck -w @redress/rules`     | TypeScript                                                          |
| `npm run check-sources -w @redress/rules` | opens each source page and looks for its wording                    |

`check-sources` only proves the wording is still on the page. A person still has to read the page to know the rule means the same thing. PDFs show up as unreadable.
