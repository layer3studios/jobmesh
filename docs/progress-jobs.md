# Jobs backend progress (branch be/jobs)

Read this first after a restart, then continue from "Next".

## Done
- Lockfile: removed the leftover three.js packages.
- B1 Locations: one resolver for every source (`src/core/location`), city list from GeoNames.
- B1 Sources: all eight read the countries in TARGET_COUNTRIES; no hard-coded India left. Refused boards are retried with growing waits, read first in the next run, and never close jobs. Workable place, Ashby and Greenhouse dates, Lever requirements and pay fields fixed.
- B1 Title filter: tech leads, architects, apprentices and working students kept. Short keywords match whole words only.
- B1 Facts with quotes on every job (`src/core/jobFacts`), English only.
- B1 Feed: filters and sorting in the database, indexes proven with explain() (`tests/models/job-feed-indexes.test.js`).
- B1 Migration: `npm run migrate:job-facts` (see "Deploying").
- B1 full suite: the same 15 failures as before the work (7 with a database, 8 without), no new ones.
- B2 Types: tagged on every job (`opportunityType`), filter in the feed.
- B2 Opportunities: collection, admin API, public API, 12 entries read on their official pages (`npm run seed:opportunities`).
- B2 YC: daily import at 05:00 (`npm run import:yc-companies` runs it by hand), 6,429 companies, matched to our boards with proof.
- B2 full suite: the same 15 failures as before the work, no new ones.
- B5: map, company page, YC list, funding rounds with admin API, hiring addresses, salaries. All under `/api/public/explore`, documented in `docs/api-jobs.md`.
- B5 full suite: 1,747 tests, 1,732 pass, the same 15 failures as before the work.

## Merging with be/users
Only `pnpm-lock.yaml` conflicts: take either side and run `pnpm install`. That branch reads job facts through `services/shared/job-facts-adapter.js`, whose names match ours. It also looks for `closesAt` and `hiringEmail` on a job, which this branch does not store: hiring addresses are per company, in `hiring_emails`.

## Next
Nothing planned. The user reviews and opens the pull request.

## Deploying B1
1. Before the new version goes live: `node src/tasks/migrate-job-facts-script.js --dry-run`, then without `--dry-run` and with `--refetch-places`. The running version ignores the new fields.
2. Deploy. The server builds the new indexes at boot.
3. Run the migration once more, for jobs saved in between. It only takes jobs that are not done yet.
4. Optional: `node src/tasks/drop-unused-indexes.js` removes the three jobs indexes nothing uses any more.
5. Add countries to TARGET_COUNTRIES one or two at a time.

## Deploying B2
1. After the deploy: `npm run seed:opportunities`, once.
2. `npm run import:yc-companies`, once. After that it runs daily with the scraper schedule.

## Deploying B5
Nothing extra. `companyKey` and the coordinates in `places` come with the B1 migration. If that already ran on some data before B5, run it once more with `--all`.
Hiring addresses are collected daily at 11:00 (`npm run collect:hiring-emails` by hand), 60 company sites per day, each about once a month.

## Decisions
- Companies are joined by `companyKey`, the name without spaces and signs. A YC company is shown on a company page only when its board is proven to be the same company.
- The hiring trend is "unknown" until a company has been watched for eight weeks, because jobs that closed before that were never seen.
- Salaries: the middle of stated yearly ranges, last twelve months, the same posting in many cities counted once, at least five postings.
- Funding: Crunchbase, PitchBook, Tracxn, CB Insights and Dealroom links are refused as a source. The collection starts empty.
- Hiring addresses: role names only (careers@, jobs@, hr@ …), on the company's own domain, and only when the words around them are about applying. Most careers@ addresses in postings are for disability accommodations or fraud reports and are left out. They are dropped after 180 days without being seen.
- Company sites are read only for YC companies that are hiring. robots.txt is respected.
- A YC company is matched to a board only when a saved posting on it names the company's exact website. Names alone were wrong for several (the board "cohere" is cohere.com, YC's Cohere is cohere.io). The posting's link is stored as proof.
- The YC list is read one batch at a time (about 100 MB of memory in all, 35 seconds). Logos and long descriptions are not kept.
- Not seeded: Mitacs Globalink 2027 and DAAD RISE 2027 (closed), Outreachy (next round has no dates yet), MLH Fellowship and LFX Mentorship (their pages could not be read far enough to confirm who may apply), EPFL, OIST, A*STAR, PM Internship and NAPS (pages did not load without a browser).
- TARGET_COUNTRIES already exists and stays the switch. Its default stays IN, so a deploy changes nothing until the variable is set.
- City data: GeoNames cities15000 (CC BY 4.0, attribution required).
- A place that could be in several countries, such as "Cambridge", is stored without a country.
- Two or more required years of experience is "not entry-level".
- An office job says nothing about who may apply, so that stays unknown.
- The feed is newest first, as asked. It used to be shuffled on purpose; shuffleKey is no longer written.
- Workable is asked for the last 14 days per country. Older jobs stay open until the daily validator finds them gone.
- Working student jobs are kept too: they are student jobs, common in Germany.
- Jobs turned down after their page was requested are remembered for 30 days (`skipped_jobs`), so they are not requested daily.
- Tests run in two lanes: database tests in order, the rest beside them.

## Known limits
- github.com/yc-oss/api states no licence. We keep a few public facts and link every company to its YC page.
- Workday answers HTTP 429 to some requests from Node that it accepts from a browser. We do not disguise the scraper; retries and "refused boards first" recover part of it.
- The tech title filter still lets some non-tech titles through ("Associate", "Business Development"). It always did; more countries make it more visible.
- The first scrape after adding a country is long, mostly because of Workday: every new job needs its own request, at most two at a time.

## How to test
From apps/backend, always against the local test database:
`MONGO_URI_TEST=mongodb://127.0.0.1:27017/jobmesh_jobs_test npm test`
