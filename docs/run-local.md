# Run the full site on this laptop

It uses the test database `jobmesh_all_test` and no keys. Scraping, emails and AI are off, so nothing is
sent anywhere. Close other heavy programs first: the laptop has 8 GB of memory.

Open three PowerShell windows. MongoDB already runs as a Windows service.

**Window 1: backend**

```powershell
cd D:\jobmesh\apps\backend
$env:MONGO_URI = "mongodb://127.0.0.1:27017/jobmesh_all_test"
$env:JWT_SECRET = "local-seeker-secret"
$env:EMPLOYER_JWT_SECRET = "local-employer-secret"
$env:GOOGLE_CLIENT_ID = "local-test"
$env:FRONTEND_URL = "http://localhost:3001"
$env:PUBLIC_API_URL = "http://localhost:3000"
$env:CORS_ALLOWED_ORIGINS = "http://localhost:3001"
$env:TARGET_COUNTRIES = "IN,US,GB,CA,IE,DE,NL,SG,AU,AE"
$env:SYNC_ENABLED = "false"
$env:EMAIL_ENABLED = "false"
$env:INTERVIEW_REMINDERS_ENABLED = "false"
node src/server.js
```

Wait for `[server] listening on http://localhost:3000`.

**Window 2: website**

```powershell
cd D:\jobmesh\apps\frontend
$env:DEV_API_PROXY_ORIGIN = "http://localhost:3000"
$env:SERVER_API_ORIGIN = "http://localhost:3000"
$env:NEXT_PUBLIC_SITE_URL = "http://localhost:3001"
$env:NEXT_PUBLIC_GOOGLE_CLIENT_ID = "local-test"
corepack pnpm dev
```

Wait for `Ready`. The first visit to each page is slow, because it is built then.

**Window 3: sign in without Google**

```powershell
cd D:\jobmesh\apps\backend
$env:MONGO_URI = "mongodb://127.0.0.1:27017/jobmesh_all_test"
$env:JWT_SECRET = "local-seeker-secret"
$env:EMPLOYER_JWT_SECRET = "local-employer-secret"
$env:GOOGLE_CLIENT_ID = "local-test"
node src/scripts/local-test-session.js
```

It prints one line each for a student, a new student without a resume, and an admin. Open http://localhost:3001, press F12,
choose Console, paste a line, press Enter and reload. (Chrome may first ask you to type `allow pasting`.)
The Google button itself does not work here. The employer side is hidden until launch. To see it, add
`--with-employer-side` to the last command and wait a minute; run it without that to hide it again.

| Open | What |
|---|---|
| http://localhost:3001 | website |
| http://localhost:3001/jobs | jobs |
| http://localhost:3001/employer | employer side, only with `--with-employer-side` |
| http://localhost:3001/admin | admin panel, with the admin line |
| http://localhost:3001/alerts | job alerts and reminders |
| http://localhost:3001/opportunities | internships, research, fellowships |
| http://localhost:3001/explore | jobs map, startups, salaries |
| http://localhost:3001/pipeline | tracker: open an application and choose Details |
| http://localhost:3001/account/answers | saved answers |
| http://localhost:3001/account/apps | Claude and ChatGPT guide, connected apps |
| http://localhost:3001/account/privacy | delete account, cancel deletion |
| http://localhost:3001/admin/dpdp | confirm a deletion, with the admin line |
| http://localhost:3000/api/health | backend status |
| http://localhost:3000/api/seeker/jobs?country=IN&entryLevel=yes,unknown | jobs with the new filters |
| http://localhost:3000/api/public/explore/map | the new jobs map |
| http://localhost:3000/api/public/opportunities | research programmes |

Resume match, suggested fixes and "Email this company" are on each job. To test with real Google
sign-in, AI and email, follow `docs/test-with-real-keys.md`.

To stop, press Ctrl+C in windows 1 and 2.
