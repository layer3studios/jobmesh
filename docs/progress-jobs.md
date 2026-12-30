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

## Next
1. B2: opportunities (types are already tagged on jobs), curated collection with admin API, YC import.
2. B5: map, company, funding, hiring emails, salary.

## Deploying B1
1. Before the new version goes live: `node src/tasks/migrate-job-facts-script.js --dry-run`, then without `--dry-run` and with `--refetch-places`. The running version ignores the new fields.
2. Deploy. The server builds the new indexes at boot.
3. Run the migration once more, for jobs saved in between. It only takes jobs that are not done yet.
4. Optional: `node src/tasks/drop-unused-indexes.js` removes the three jobs indexes nothing uses any more.
5. Add countries to TARGET_COUNTRIES one or two at a time.

## Decisions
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
- Workday answers HTTP 429 to some requests from Node that it accepts from a browser. We do not disguise the scraper; retries and "refused boards first" recover part of it.
- The tech title filter still lets some non-tech titles through ("Associate", "Business Development"). It always did; more countries make it more visible.
- The first scrape after adding a country is long, mostly because of Workday: every new job needs its own request, at most two at a time.

## How to test
From apps/backend, always against the local test database:
`MONGO_URI_TEST=mongodb://127.0.0.1:27017/jobmesh_jobs_test npm test`
