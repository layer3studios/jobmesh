# Test Google sign-in, AI and email with your own keys

The keys stay in two files on your laptop that Git ignores. Never paste a key in a chat, a commit or an issue.

Everything still runs on the test database. Scraping stays off.

## 1. Get the keys

Take only the ones you want to test. The rest keeps working without them.

| To test | Where | What you get |
|---|---|---|
| Google sign-in | https://console.cloud.google.com/apis/credentials | an OAuth client ID that ends in `.apps.googleusercontent.com` |
| AI | https://aistudio.google.com/apikey | an API key |
| Email | https://resend.com/api-keys | an API key that starts with `re_` |

**Google sign-in:** choose *Create credentials*, *OAuth client ID*, type *Web application*. Under
*Authorised JavaScript origins* add both `http://localhost:3001` and `http://localhost`. No redirect
address is needed. Make a new client for this. Do not use the one of the live site.

**Email:** without a domain of your own in Resend, the sender must be `onboarding@resend.dev`, and it can
write only to the address you registered at Resend. So sign in to JobMesh with that same address.

## 2. Put them in two files

**`apps/backend/.env`** (new file)

```
MONGO_URI=mongodb://127.0.0.1:27017/jobmesh_all_test
JWT_SECRET=local-seeker-secret
EMPLOYER_JWT_SECRET=local-employer-secret
FRONTEND_URL=http://localhost:3001
PUBLIC_API_URL=http://localhost:3000
CORS_ALLOWED_ORIGINS=http://localhost:3001
TARGET_COUNTRIES=IN,US,GB,CA,IE,DE,NL,SG,AU,AE
SYNC_ENABLED=false
INTERVIEW_REMINDERS_ENABLED=false

GOOGLE_CLIENT_ID=your-client-id
GEMMA_API_KEYS=your-google-ai-key
SEEKER_AI_DAILY_LIMIT=20

EMAIL_ENABLED=true
RESEND_API_KEY=your-resend-key
EMAIL_FROM_ADDRESS=onboarding@resend.dev
USER_EMAIL_DAILY_CAP=5
```

Leave out the lines of what you do not test. Without email, write `EMAIL_ENABLED=false`.

**`apps/frontend/.env.local`** (new file)

```
DEV_API_PROXY_ORIGIN=http://localhost:3000
SERVER_API_ORIGIN=http://localhost:3000
NEXT_PUBLIC_SITE_URL=http://localhost:3001
NEXT_PUBLIC_GOOGLE_CLIENT_ID=your-client-id
```

The client ID is the same in both files. It is not a secret. The other keys go only in the backend file:
anything that starts with `NEXT_PUBLIC_` is visible to every visitor.

Check that Git ignores both. This must print two lines:

```powershell
cd D:\jobmesh
git check-ignore apps/backend/.env apps/frontend/.env.local
```

## 3. Start

Use **two new PowerShell windows**. In a window where you followed `run-local.md`, the old values win over the file.

```powershell
cd D:\jobmesh\apps\backend
node src/server.js
```

```powershell
cd D:\jobmesh\apps\frontend
corepack pnpm dev
```

After you change a file, stop that window with Ctrl+C and start it again.

## 4. Try it

**Google sign-in**
1. Open http://localhost:3001/login and use the Google button.
2. You land on the jobs page with your initial or picture at the top right.

If Google says *origin not allowed*, check the two origins from step 1. A change there can take some minutes.

**AI**
1. Open http://localhost:3001/profile, upload a resume and give consent. Without a key this step fails. Use a
   made-up resume if your key is on the free plan: Google may use what free keys send to improve its products.
2. Open a job and choose *Suggest fixes*, then *Email this company*.
3. Open http://localhost:3001/pipeline, then *Details* on an application, and *Show questions to prepare*.
4. The rule-based answer shows at once. The AI answer appears in the same place when it is ready.

*AI is off right now* means that the backend did not read `GEMMA_API_KEYS`. Each person has 20 AI uses a day.

**Email**
1. On http://localhost:3001/alerts make a wide alert, for example one country, and set the time to the next full hour.
2. Look at the preview first. An alert with no new matches sends nothing, and the test jobs count as
   new for 14 days after they were collected.
3. Leave the backend running. The email leaves within five minutes after that hour.
4. Open the unsubscribe link in it on this laptop: it points to `localhost`. The alert must then show as off.

The backend window prints `[user-email] sent 1 email(s)`. If not, look at *Logs* on resend.com.

"Email this company" and follow-up emails are never sent by JobMesh. They open in your own Gmail.

**Claude or ChatGPT** cannot reach `localhost`. Test that after the site is live, with the address on
http://localhost:3001/account/apps (on the live site it is `https://api.jobmesh.in/mcp`).

## 5. Afterwards

Delete both files, or at least the key lines, **before you run the backend tests**. Revoke any key you no
longer need on the page where you made it.

Use `GEMMA_API_KEYS` and not `GROQ_API_KEYS`: our privacy notice names only Google as the AI service.
Before Groq is used on the live site, the notice must name it too.
