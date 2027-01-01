# Web screens: progress

Work happens on `feat/web-screens`, made from `dev` (2db0396). Only the test database `jobmesh_all_test` is used.

| Part | State |
| --- | --- |
| 1. Job filters and proof labels | done |
| 2. Job alerts | done: `/alerts`, "Save as alert" on the jobs page, reminder emails |
| 3. Opportunities page | done: `/opportunities`, in the top bar, footer and phone menu |
| 4. Resume match | done: in the job detail, `components/seeker/career/` |
| 5. Email this company | done: in the job detail |
| 6. Tracker | done: "Details" on each application in `/pipeline`, `components/seeker/tracker/` |
| 7. Explore | done: `/explore`, `components/seeker/explore/`; only `create-jobs-map.ts` touches MapLibre |
| 8. Profile, connected apps, account deletion | done: `/account/answers`, `/account/apps`, `/account/privacy`, admin `/admin/dpdp`; linked from the bottom of `/profile` |
| 9. Worldwide wording, privacy notice message | done: `theme/copy-seeker*.ts`, structured data, `/tech-jobs` pages now count Indian jobs only, `legal/PrivacyUpdateMessage.tsx` |
| `/employer/login` hidden by the flag | done: one check in `app/(employer)/employer/layout.tsx` covers every employer page |
| 32 old frontend tests | fixed, none deleted: each expected an older screen or lacked a mock |
| Before / after screenshots | done on two production builds (2db0396 and this branch), dark, 1280 and 360 px: only the added links, filters, facts, sections and wording differ |
| docs/test-with-real-keys.md | done |

## Where things are

- Filters: `components/seeker/dashboard/` holds the logic (`filter-state`, `filter-options`, `filter-groups`, `feed-query`);
  `DashboardFilterBar`, `DashboardMorePanel` and `DashboardFilterSheet*` only draw it.
- Facts of a job in words: `components/seeker/JobDetailPanel/job-fact-text.ts`. Unknown is null there and "Not stated" on the page.

- Alerts: `components/seeker/alerts/`. `criteria-from-filters.ts` turns jobs filters into an alert and names what does not fit.
- New API calls go through `api/seeker-request.ts`; pages load with `hooks/shared/useLoad.ts`; rows and forms use `styles/career-tools.css` (`ct-`).

## Decisions

- "New this week" now asks the server. Before, it hid jobs older than 3 days from the loaded page only.
- Pay is a yearly amount in a chosen currency. Older links with `salMin`/`salMax` (lakh rupees) still work.
- Two older faults were fixed on the way: a phone could keep the computer menu (`useViewport`), and a "not found" page
  switched a dark site to light for good (`ThemeProvider`).
- The admin panel has no phone menu and is wider than a phone. It was so before; not part of this work.
