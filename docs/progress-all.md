# Joining be/jobs and be/users: progress

Work happens on `dev`. Only the test databases `jobmesh_all_test` and `jobmesh_size_test` are used.

| Part | State |
| --- | --- |
| 1. Merge be/jobs, then be/users | done (284d8a8, db7ad27) |
| 2. Users side reads the real job facts | done |
| 3. 7-day deletion wait, old-request report, 2-year audit log | done |
| 4a. The 15 known test failures | explained and fixed, see below |
| 4b. Backend suite (228 files, over 1,900 tests), type check, production build | all pass, run again after the last code change |
| 4b. Frontend tests | 32 of 984 fail, the same 32 as before the join (old employer and layout tests) |
| 4c. User walk, isolation, admin checks | pass, now permanent tests: `tests/api/{seeker-journey,user-isolation,route-access}.test.js` |
| 4c. Real server scrape | done twice: 5 companies per source, 8 sources, 10 countries |
| 4d. Size test with 50,000 jobs | done, database dropped, results below |
| 5. docs/api-all.md, docs/go-live.md, docs/run-local.md | done, run-local tried word for word |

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

## Size test: 50,000 jobs of about 17 KB, on the laptop

| What | Time | Peak memory of the process |
| --- | --- | --- |
| Migration, first run | 103 s | 261 MB |
| Migration, second run | 2 s, nothing changed | 72 MB |
| Migration cut off half-way, then resumed | went on from where it stopped | 259 MB |
| Filters | 0.03 to 0.25 s | 349 MB (server) |
| Text search | 0.1 to 0.4 s, ten at once 1 s | 349 MB (server) |
| Filter choices, uncached | 2.1 s, then 0.02 s | 349 MB (server) |
| Map, uncached | 0.9 s, then 0.02 s | 349 MB (server) |
| 200 alerts, sent to a fake sender | 35 s, about 9 s per batch of 50 | 222 MB |

It found a real problem, now fixed: late pages, counts and the list of company names took from 9
seconds to minutes, because Mongo tried twelve indexes against each other. `job-index-choice.js` names
the index now. Ranked text searches run one at a time (`job-text-ranking.js`), and a search that
matches more than 5,000 jobs is shown newest first.

## Scrape on the real server, schedules blocked

- First run: 1,286 jobs from 8 sources, every board read in full. Workable has no company boards here:
  it is searched by country, limited to one page per country for the test.
- Second run: 2 new jobs (Lever posted them in between), 0 duplicates, 0 jobs closed by mistake.
- Every "yes" for visa and entry-level has its quote. Server peak: 660 MB, while also answering requests.

## Open points

- The UI needs a Cancel button for deletion, an admin confirmation step, and the tracker stages
  `assessment` and `withdrawn`. The new features have no screens yet.
- 32 old frontend tests fail, the same ones as on a46615f: they describe screens that changed since.
- Not tested, because it needs real accounts or the live server: SES, Resend and SNS, real AI answers,
  Google sign-in, connecting Claude or ChatGPT, nginx, and the migration on the production data.
- The privacy notice text changed, its version number did not.
