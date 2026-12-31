# Joining be/jobs and be/users: progress

Work happens on `dev`. Only the test databases `jobmesh_all_test` and `jobmesh_size_test` are used.

| Part | State |
| --- | --- |
| 1. Merge be/jobs, then be/users | done (284d8a8, db7ad27) |
| 2. Users side reads the real job facts | done |
| 3. 7-day deletion wait, old-request report, 2-year audit log | done |
| 4a. The 15 known test failures | explained and fixed, see below |
| 4b. Full backend suite (1,888 tests), type check, production build | all pass |
| 4b. Frontend tests | 32 of 984 fail, the same 32 as before the join (old employer and layout tests) |
| 4c. User walk, isolation, admin checks | pass, now permanent tests: `tests/api/{seeker-journey,user-isolation,route-access}.test.js` |
| 4c. Real server scrape | next |
| 4d. Size test with 50,000 jobs | to do |
| 5. docs/api-all.md, docs/go-live.md | to do |

## What changed when the halves were joined

- `src/services/shared/job-facts-adapter.js` is the one place where alerts, resume match, cold email,
  reminders and MCP read a job. It reads only the stored facts. "Unknown" is `null`, never a yes or no.
- Alerts can also filter on `isVisaSponsoredOnly` and `canApplyFrom`.
- Closing dates are a new stored fact (`closesAt`, `closesAtQuote`), so `FACTS_VERSION` is 2 and the
  migration reads older jobs again.
- Cold email takes its address from `hiring_emails` and says where that address was published.

## Account deletion

- 7 days to cancel: `POST /api/dpdp/rights-requests/:id/cancel`. Emails stop as soon as deletion is asked for.
- The nightly job deletes only after 7 days, and only while `erasureCronEnabled` is on (off by default).
- An admin must send `{"isWaitingPeriodSkipped": true}` to delete someone sooner. "Fulfil all" skips them.
- Old requests marked done: `node src/scripts/report-old-erasure-requests.js` lists them and changes nothing.

## The 15 known failures

| Tests | Cause |
| --- | --- |
| gemma-runtime, model-cascade, bulk-import-parsers, interview-notification-service, resume-ctc-normalisation, resume-parser-service, run-scraper-hook, assignment-validators, scraper-flow | Old tests: they stopped before running, because no database address was set |
| assignment-mount-order | Old test: the routes moved from server.js to register-routes.js |
| employer-company-routes (3) | Old test: signing up a company now makes the founder by itself |
| public-apply-assignment-exposure | Old test: the careers page got two more fields |
| admin-analytics-routes | Old test (admins have their own login now), and **a real bug** behind it |
| interview-email-templates | **A real bug** |

Real bugs, both fixed:

1. The admin funnel counted `job_detail_viewed`, but the website sends `job_viewed`, so job views were always 0.
2. Interview emails said "GMT+5:30" instead of "IST" when the server's language is US English.
