# Rules

Works out which complaint routes are open to someone, when each one opens and the last day to use it. The rules for each country are in `packs/`, one YAML file per region.

```ts
import { routesFor } from '@redress/rules'

routesFor({ country: 'GB', sector: 'telecom', complaint: '2026-12-01' }, '2026-12-28')
// [{ id: 'gb-telecom-adr', state: 'waiting', opens: '2027-01-12', closes: null, needs: [], ... }]
```

It needs Node 26, which has the `Temporal` date API and runs TypeScript files directly.

## Proofs

`src/prover.ts` turns a rule into equations over unknown dates and asks the Z3 solver for a case that breaks a promise. `test/proofs.test.ts` uses it for two questions:

- Can someone who complained in time be shut out before the route opens?
- Does a new version of a rule make anyone wait longer or lose time to file?

An answer of `null` means no such case exists between 2001 and 2060. Anything else is an example with dates. The solver checks that a rule makes sense, and a person still has to check that it matches the law.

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
