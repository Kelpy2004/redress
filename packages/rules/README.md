# Rules

Works out which complaint routes are open to someone, when each one opens and the last day to use it. The rules for each country are in `packs/`, one YAML file per region.

```ts
import { routesFor } from '@redress/rules'

routesFor({ country: 'GB', sector: 'telecom', complaint: '2026-12-01' }, '2026-12-28')
// [{ id: 'gb-telecom-adr', state: 'waiting', opens: '2027-01-12', closes: null, needs: [], ... }]
```

It needs Node 26, which has the `Temporal` date API and runs TypeScript files directly.

## Add a country

1. Copy a file in `packs/` and change it. `src/packs.ts` describes every field.
2. Take each number from an official page. Put the page in `source.url` and the exact wording in `source.mentions`.
3. Add a test to `test/routes.test.ts` with dates you worked out by hand.
4. Run the three commands below.

| Command                                   | What it does                                                |
| ----------------------------------------- | ----------------------------------------------------------- |
| `npm test -w @redress/rules`              | engine tests, and the comparison with the live app's engine |
| `npm run typecheck -w @redress/rules`     | TypeScript                                                  |
| `npm run check-sources -w @redress/rules` | opens each source page and looks for its wording            |

`check-sources` only proves the wording is still on the page. A person still has to read the page to know the rule means the same thing. PDFs show up as unreadable.
