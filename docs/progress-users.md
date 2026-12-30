# Progress: users half of the backend (branch be/users)

Backend only. Read this first after a restart, then continue at "Next". Routes with real example responses are in `api-users.md`.

## Done

**B3 job alerts**
- Email provider chosen by `EMAIL_PROVIDER` (`resend` or `ses`). A suppression list is checked before every send.
- Saved searches (`job_alerts`), daily or weekly in the user's time zone, off by default. A worker takes small batches, runs each distinct search once and queues emails in `user_emails`. `user_email_items` stops the same job going to the same user twice.
- Signed one-click unsubscribe, List-Unsubscribe headers, SES bounces and complaints through a signature-checked SNS webhook.
- Reminders: saved job closing soon, follow-up due.
- Daily cap (`USER_EMAIL_DAILY_CAP`) and off switch (feature flag `userEmailsEnabled`).

**B4 get noticed**
- One AI task service: queued, cached, limited per user per day, with rule-based results when AI is unavailable.
- Resume match, resume fixes, cold email, LinkedIn search link, tracker, interview prep, saved answers.

**B6 MCP connector**
- `POST /mcp` with three public tools and three signed-in tools, on the official SDK v2.
- OAuth 2.1 with PKCE for the signed-in tools, consent page, and a list of connected apps the user can disconnect.
- Off switch: feature flag `mcpEnabled`.

All new user data is in the privacy export and erasure (`services/dpdp/seeker-data-service.js`).

## Next

Everything in the brief is built. Left to do, all outside this branch's code:

- Set the environment variables below, then try real sending (SES, SNS, Gmail's unsubscribe button), real AI answers, and a real connection from Claude and ChatGPT. None of these has been tried.
- When be/jobs stores a closing date and a hiring email, check the two constants in `job-facts-adapter.js`.
- The UI: `api-users.md` has every route. It must learn the stages `assessment` and `withdrawn`.

## New environment variables

All are explained in `apps/backend/.env.example`.

- Must be set in production: `PUBLIC_API_URL` (`https://api.jobmesh.in`; unsubscribe links and the MCP sign-in break without it), `EMAIL_LINK_SECRET`, `ALERT_EMAIL_FROM_ADDRESS`, `EMAIL_POSTAL_ADDRESS`.
- For SES: `EMAIL_PROVIDER=ses`, `AWS_SES_REGION`, `AWS_SES_ACCESS_KEY_ID`, `AWS_SES_SECRET_ACCESS_KEY`, `AWS_SES_CONFIGURATION_SET`, `AWS_SES_SNS_TOPIC_ARN`.
- Limits with defaults: `USER_EMAIL_DAILY_CAP` (100), `SEEKER_AI_DAILY_LIMIT` (20).

## Decisions

- Job facts from the jobs session are read only in `services/shared/job-facts-adapter.js`. It reads the fields be/jobs documents in `api-jobs.md` (`places`, `applyScope`, `visaSponsorship`, `entryLevel` and so on) and falls back to the older fields. `closesAt` and `hiringEmail` are guesses until be/jobs stores them: rename the two constants there if it picks other names. Until then closing-soon reminders have nothing to send (jobs posted by employers have a deadline, but they are not on the student board and cannot be saved there), and no published hiring email is found.
- be/jobs renames the options of `buildJobsQuery`, which ignores names it does not know. Always search through `buildJobSearchQuery` in the adapter, which gives both spellings. `tests/services/seeker/job-search-filters.test.js` fails if a filter stops working.
- `target-countries.js` is imported as a whole module, because be/jobs removes its `COUNTRIES` export.
- The follow-up date restarts on every stage change, and only applies to `applied`, `screening` and `assessment`.
- Two new stages: `assessment` and `withdrawn`. The frontend list (`pipeline-stages.ts`) does not know them yet.
- MCP uses `@modelcontextprotocol/server`, not `@modelcontextprotocol/sdk`: the old package only gets maintenance fixes, and the new one serves both the 2025 and the 2026 protocol.
- The new SDK has no OAuth server, so there is a small one in `api/mcp/oauth-routes.js`. Only hashes of tokens are stored. A token works for `/mcp` only, never for the website's own API.
- Apps register themselves (dynamic client registration). Client ID metadata documents are not supported yet; Claude and ChatGPT do not need them.
- MCP answers leave out notes, contact details and resume text.

## Known limits

- `trust proxy` is not set in `server.js`. Behind a proxy every visitor has the same address, so limits per address are shared by all of them.
- The existing erasure flow does not delete the `users` document itself. This branch did not change that.

## Merging

- Trial merge with be/jobs at 3834481 on 2026-12-30: the only conflict is `pnpm-lock.yaml`. Take either side and run `corepack pnpm install --no-frozen-lockfile`. The tests of this branch's features passed on the merged code.
- After the merge, run the jobs migration first. City and work-mode filters only find jobs that have the stored facts.

## How to test

From `apps/backend` (install once with `corepack pnpm install --no-frozen-lockfile --filter backend`):

```
export MONGO_URI_TEST=mongodb://127.0.0.1:27017/jobmesh_users_test
node --test --test-concurrency=1 "tests/**/*.test.js"      # everything
node --test --test-concurrency=1 tests/path/one.test.js    # one file
```

Set only `MONGO_URI_TEST`. The test helper points the app at it.

## Test runs

All runs: local database `jobmesh_users_test`, each on a clean copy of the commit.

| When | Commit | Passed | Failed | New failures |
|---|---|---|---|---|
| Before any change (dev) | - | see note | 14, plus one file that was stopped by hand | - |
| After B3 | 753b204 | 1681 | 15 | none |
| After B4 | ecbe0d1 | 1704 | 15 | none |
| After B6 and the job facts | cb59986 | 1733 | 15 | none |

The first run had 1652 tests. The 15 are the 14 that already failed on dev, plus `leetcode-username-validation.test.js`. That one only fails with `--test-force-exit` (Node crashes while exiting) and passes without it.
