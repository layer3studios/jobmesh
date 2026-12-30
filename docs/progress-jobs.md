# Jobs backend progress (branch be/jobs)

Read this first after a restart, then continue from "Next".

## Done
- Lockfile: removed the leftover three.js packages.

## Next
Step B1, in this order:
1. Locations: one resolver (country, city, remote) used by every source; add Germany and the Netherlands.
2. Sources: Workday retries and refused boards first; Workable, Ashby, Greenhouse and Lever field fixes; remove hard-coded India logic.
3. Title filter, job facts with quotes, English detection.
4. Feed filters, sorting, indexes with explain() proof.
5. Migration script with dry run, docs/api-jobs.md, full tests, small real scrape.

Then B2 (opportunities, YC import) and B5 (map, company, funding, hiring emails, salary).

## Decisions
- TARGET_COUNTRIES already exists and stays the switch. Its default stays IN, so a deploy changes nothing until the variable is set.
- City data: GeoNames cities15000 (CC BY 4.0, attribution required).
- A place that could be in several countries, such as "Cambridge", is stored as unknown.
- Tests run in two lanes: database tests in order, the rest beside them.

## How to test
From apps/backend, always against the local test database:
`MONGO_URI_TEST=mongodb://127.0.0.1:27017/jobmesh_jobs_test npm test`
