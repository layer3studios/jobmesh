# Web screens: progress

Work happens on `feat/web-screens`, made from `dev` (2db0396). Only the test database `jobmesh_all_test` is used.

| Part | State |
| --- | --- |
| 1. Job filters and proof labels | done |
| 2. Job alerts | |
| 3. Opportunities page | |
| 4. Resume match | |
| 5. Email this company | |
| 6. Tracker | |
| 7. Explore | |
| 8. Profile, connected apps, account deletion | |
| 9. Worldwide wording, privacy notice message | |
| `/employer/login` hidden by the flag | done: one check in `app/(employer)/employer/layout.tsx` covers every employer page |
| 32 old frontend tests | |
| Before / after screenshots | "before" taken on 2db0396, desktop and 360 px |
| docs/test-with-real-keys.md | |

## Where things are

- Filters: `components/seeker/dashboard/` holds the logic (`filter-state`, `filter-options`, `filter-groups`, `feed-query`);
  `DashboardFilterBar`, `DashboardMorePanel` and `DashboardFilterSheet*` only draw it.
- Facts of a job in words: `components/seeker/JobDetailPanel/job-fact-text.ts`. Unknown is null there and "Not stated" on the page.

## Decisions

- "New this week" now asks the server. Before, it hid jobs older than 3 days from the loaded page only.
- Pay is a yearly amount in a chosen currency. Older links with `salMin`/`salMax` (lakh rupees) still work.
