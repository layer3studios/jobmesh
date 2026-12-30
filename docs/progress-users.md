# Progress: users half of the backend (branch be/users)

Backend only. Read this first after a restart, then continue at "Next".

## Plan

**B3 job alerts**
1. Email: SES behind the same client shape as Resend, chosen by `EMAIL_PROVIDER`. Suppression list checked before every real send.
2. `job_alerts` (saved searches) + routes. Off by default, daily or weekly, in the user's time zone.
3. Worker: every few minutes take a small batch of due alerts, run each distinct search once, queue emails in `user_emails`, send them one by one. A ledger (`user_email_items`) stops the same job going to the same user twice.
4. Signed unsubscribe link + List-Unsubscribe headers. SES events through a signature-checked SNS webhook.
5. Reminders (saved job closing soon, follow-up due) through the same queue.
6. Daily cap from the environment, off switch in feature flags.

**B4 get noticed**: one queued, cached, per-user-limited AI task service; then match, resume fixes, cold email, LinkedIn link, tracker, interview prep, saved answers.

**B6 MCP connector**: public read-only tools first, then OAuth and the signed-in tools.

## Done

- Setup and code reading.

## Next

- B3.1 email provider.

## Decisions

- Job fields from the jobs session (country, who can apply, visa, entry level, opportunity type) are read only in `services/shared/job-facts-adapter.js`. It accepts missing fields.

## How to test

From `apps/backend` (install once with `corepack pnpm install --no-frozen-lockfile --filter backend`):

```
export MONGO_URI_TEST=mongodb://127.0.0.1:27017/jobmesh_users_test MONGO_URI=$MONGO_URI_TEST
node --test --test-concurrency=1 "tests/**/*.test.js"      # everything
node --test --test-concurrency=1 tests/path/one.test.js    # one file
```

Baseline before any change: see "Test runs".

## Test runs
