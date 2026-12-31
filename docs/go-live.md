# Going live

Steps in order. Run them on the server, in the repository folder, unless noted. Times are from
a laptop with 50,000 jobs; the server will differ.

Pick a quiet hour that is not close to 06:00, 09:00 or 11:00, when scraping and checks start.

## 0. Before the day

- [ ] The UI for the new features is ready, or you accept that they are only in the API for now.
- [ ] `dev` is merged into `main` through a pull request.
- [ ] You know the server's current commit: `git rev-parse HEAD`. Write it down, step 10 needs it.
- [ ] In AWS SES (only if you switch to it): the domain is verified, the account is out of the
      sandbox, and a configuration set sends bounces and complaints to an SNS topic.

## 1. Backup

```bash
mongodump --uri "$MONGO_URI" --gzip --archive=jobmesh-$(date +%F).gz
ls -lh jobmesh-*.gz            # not empty
cp apps/backend/.env ~/env-backup-$(date +%F)
```

Copy both files to another machine. Test the backup once, on any other machine or database name:

```bash
mongorestore --uri "mongodb://127.0.0.1:27017" --gzip --archive=jobmesh-2027-01-05.gz \
  --nsFrom "jobmesh.*" --nsTo "jobmesh_restore_test.*"   # use your real database name
```

## 2. Get the new code, without restarting

```bash
git fetch && git checkout main && git pull
corepack pnpm install --frozen-lockfile
```

The running server keeps the old code in memory until step 6.

## 3. Environment variables (`apps/backend/.env`)

| Variable | Value | Without it |
|---|---|---|
| `PUBLIC_API_URL` | `https://api.jobmesh.in` | unsubscribe links and the MCP address point to the website and fail |
| `EMAIL_LINK_SECRET` | `openssl rand -hex 32`. Never change it later | the login secret is used. Changing it breaks the links in sent emails |
| `EMAIL_POSTAL_ADDRESS` | your postal address | the footer has none; bulk email law in several countries asks for it |
| `ALERT_EMAIL_FROM_ADDRESS` | for example `alerts@jobmesh.in` | `EMAIL_FROM_ADDRESS` is used |
| `USER_EMAIL_DAILY_CAP` | start with `100` | 100 |
| `SEEKER_AI_DAILY_LIMIT` | per user and day | 20 |
| `TARGET_COUNTRIES` | start with `IN` | `IN` |
| `EMAIL_PROVIDER` | `resend` or `ses` | `resend` |
| `AWS_SES_REGION`, `AWS_SES_CONFIGURATION_SET`, `AWS_SES_SNS_TOPIC_ARN` | only for SES | the SES webhook refuses every message |
| `AWS_SES_ACCESS_KEY_ID`, `AWS_SES_SECRET_ACCESS_KEY` | only for SES without an IAM role | the server's IAM role is used |

Check that these are already there: `FRONTEND_URL`, `COOKIE_DOMAIN`, `CORS_ALLOWED_ORIGINS`,
`RESUME_URL_SECRET`, `ASSIGNMENT_URL_SECRET`, `RESEND_WEBHOOK_SECRET`.

The privacy notice changed (audit log kept for 2 years). `DPDP_NOTICE_VERSION` is still
`v1.0-2026-07`. If your lawyer wants people to agree again, raise it now.

## 4. Read-only check of old deletion requests

```bash
cd apps/backend && node src/scripts/report-old-erasure-requests.js
```

It lists people whose request was once marked done while the account still exists. It changes
nothing, and nothing deletes them automatically. Decide about each person by hand.

## 5. Migration, before the restart

The old version ignores the new fields, so this is safe while the old site runs. Stopping it
half-way is safe too: start it again and it goes on from there.

```bash
cd apps/backend
node src/tasks/migrate-job-facts-script.js --dry-run          # counts only
node src/tasks/migrate-job-facts-script.js --refetch-places   # writes
```

50,000 jobs took 1 minute 45 seconds, with at most 261 MB of memory. `--refetch-places` asks
Workable for the real place of old Workable jobs, one every 0.3 seconds, so it takes longer.

It closes open jobs that are not in English (status `expired`, with the reason). It deletes nothing.

**Do not skip this step.** Filters, the map and job alerts find only migrated jobs.

## 6. Restart

```bash
cd apps/frontend && corepack pnpm build && cd ../..   # build first: the old site stays up
pm2 list                                              # the real names on your server
pm2 restart <backend name> <frontend name> --update-env
pm2 logs <backend name> --lines 50
```

`NEXT_PUBLIC_*` values are fixed at build time. The first start builds about twelve new indexes
on the jobs collection, so searches may be slow for a few minutes. Wait for
`listening`, and for no `index` errors in the log.

Then run the migration once more, for jobs the old version saved in between:

```bash
cd apps/backend && node src/tasks/migrate-job-facts-script.js
```

## 7. Fill the new collections, once

```bash
npm run seed:opportunities     # research programmes and fellowships
npm run import:yc-companies    # Y Combinator companies
```

Optional, later: `node src/tasks/drop-unused-indexes.js` removes indexes nothing reads.

## 8. nginx

The backend knows visitors only through two headers. Without them all visitors share one limit
and people get "Too many requests". Details: `apps/nginx/README.md`.

```bash
sudo nginx -T | grep -nE "server_name|location|X-Forwarded-For|X-Real-IP"
```

- `api.jobmesh.in`, every `location` that proxies:
  `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;`
- `jobmesh.in`, `hire.`, `admin.`, `apply.`, `health.`: `proxy_set_header X-Real-IP $remote_addr;`

These addresses on `api.jobmesh.in` are new and must reach Express: `/mcp`, `/oauth/*`,
`/.well-known/*`. The config in this repository sends the whole host there.

```bash
sudo nginx -t && sudo systemctl reload nginx

# The number must fall each time, also with the faked header:
curl -si https://api.jobmesh.in/api/public/interviews/check | grep -i ratelimit-remaining
curl -si -H "X-Forwarded-For: 1.2.3.4" https://api.jobmesh.in/api/public/interviews/check | grep -i ratelimit-remaining
```

Run the first one again from a phone on mobile data: it must start near the top.

## 9. Checks

```bash
curl -s https://api.jobmesh.in/api/health
curl -s "https://api.jobmesh.in/api/seeker/jobs?limit=1&country=IN" | head -c 600     # places, workMode, …
curl -s https://api.jobmesh.in/api/seeker/jobs/facets | head -c 400                    # no empty lists
curl -s https://api.jobmesh.in/api/public/explore/map | head -c 400
curl -s https://api.jobmesh.in/.well-known/oauth-protected-resource/mcp                # says api.jobmesh.in
```

By hand:

- [ ] Sign in, save an alert for yourself, get the email, click unsubscribe.
- [ ] Add `https://api.jobmesh.in/mcp` as a connector in Claude and in ChatGPT, and search.
- [ ] Ask for deletion with a test account, then cancel it.
- [ ] With SES: send to `bounce@simulator.amazonses.com` and see that the address gets blocked.
- [ ] `curl -s https://api.jobmesh.in/api/seeker/alerts` answers "Unauthorized" without a `stack`.
      With one, `NODE_ENV=production` is missing.
- [ ] `pm2 monit`: the backend stays well below 1 GB during the next scrape.

### Turn things on slowly

| What | How |
|---|---|
| Countries | Add one or two to `TARGET_COUNTRIES`, restart, look at one full scrape, then add the next |
| Alert emails | Raise `USER_EMAIL_DAILY_CAP` over some weeks. The worker sends at most 50 alerts every 5 minutes |
| Account deletion | The nightly job is **off**. Turn on the flag `erasureCronEnabled` in the admin panel when you are ready. It deletes 7 days after the request |

Flags in the admin panel stop a feature at once, without a restart: `userEmailsEnabled`,
`mcpEnabled`, `erasureCronEnabled`.

## 10. Going back

1. Try the flags above first. They solve most problems with one feature.
2. Old code:

```bash
git checkout <the commit from step 0>
corepack pnpm install --frozen-lockfile
cd apps/frontend && corepack pnpm build && cd ../..
pm2 restart <backend name> <frontend name> --update-env
```

The database can stay as it is: the migration only added fields, and the old version ignores
them. Jobs closed for their language stay closed.

3. Restore the backup only if data is really damaged. It removes everything written since step 1,
   such as new applications and accounts:

```bash
pm2 stop <backend name>
mongorestore --uri "$MONGO_URI" --gzip --archive=jobmesh-2027-01-05.gz --drop
pm2 restart <backend name>
```

People erased after the backup would come back with a restore. Compare with the list of finished
deletion requests and erase them again.
