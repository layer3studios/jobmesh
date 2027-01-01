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

It prints one line each for a student and an admin. Open http://localhost:3001, press F12,
choose Console, paste a line, press Enter and reload. (Chrome may first ask you to type `allow pasting`.)
The Google button itself does not work here. The employer side is hidden until launch. To see it, add
`--with-employer-side` to the last command and wait a minute; run it without that to hide it again.

| Open | What |
|---|---|
| http://localhost:3001 | website |
| http://localhost:3001/jobs | jobs |
| http://localhost:3001/employer | employer side, only with `--with-employer-side` |
| http://localhost:3001/admin | admin panel, with the admin line |
| http://localhost:3000/api/health | backend status |
| http://localhost:3000/api/seeker/jobs?country=IN&entryLevel=yes,unknown | jobs with the new filters |
| http://localhost:3000/api/public/explore/map | the new jobs map |
| http://localhost:3000/api/public/opportunities | research programmes |

The new features have no screens yet: see them through the API, `docs/api-all.md`.

To stop, press Ctrl+C in windows 1 and 2.
