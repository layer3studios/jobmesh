# Users API

> Replaced by [api-all.md](api-all.md), which has the current fields. Kept for its history.

Routes added on branch `be/users`. The example responses are real output from the test database.

**Common rules**

- Routes marked "login" need the seeker cookie `tj_token`. Without it they answer `401`.
- Success is `{ "data": ... }`. Errors are `{ "error": "message to show", "code": "STABLE_CODE" }`.
- Ids that belong to another user answer `404`, the same as ids that do not exist.
- Dates are ISO 8601 in UTC.

## Job alerts (login)

An alert is a saved search. It sends nothing until `isEnabled` is `true`. A user can save 10.

| Field | Values |
|---|---|
| `criteria.keywords` | Up to 120 characters. Every word must match. A comma means "or". |
| `criteria.countryCode` | Two-letter code, such as `IN` |
| `criteria.city` | Text |
| `criteria.workMode` | `remote`, `hybrid`, `on-site` |
| `criteria.opportunityType` | `job`, `internship`, `apprenticeship`, `research` |
| `criteria.isEntryLevelOnly` | `true` or `false` |
| `frequency` | `daily` (default) or `weekly` |
| `weekday` | 1 (Monday, default) to 7 (Sunday). Used when weekly. |
| `sendHour` | 0 to 23, default 8, in the user's time zone |
| `timezoneId` | Required. Send `Intl.DateTimeFormat().resolvedOptions().timeZone`. |
| `name` | Optional. Written from the search when left out. |

At least one criterion is needed.

### `POST /api/seeker/alerts` → 201

```json
{ "criteria": { "keywords": "react, node", "countryCode": "IN", "city": "Pune", "workMode": "remote", "opportunityType": "internship", "isEntryLevelOnly": true },
  "frequency": "weekly", "weekday": 1, "sendHour": 8, "timezoneId": "Asia/Kolkata", "isEnabled": true }
```

```json
{
  "data": {
    "id": "6b350f19079d081b2d2cb622",
    "name": "react, node · entry level · internship · remote · Pune · IN",
    "criteria": {
      "keywords": "react, node", "countryCode": "IN", "city": "Pune",
      "workMode": "remote", "opportunityType": "internship", "isEntryLevelOnly": true
    },
    "frequency": "weekly",
    "timezoneId": "Asia/Kolkata",
    "sendHour": 8,
    "weekday": 1,
    "isEnabled": true,
    "disabledReason": null,
    "nextRunAt": "2027-01-04T02:30:00.000Z",
    "lastRunAt": null,
    "createdAt": "2026-12-30T14:03:05.557Z",
    "updatedAt": "2026-12-30T14:03:05.557Z"
  }
}
```

`disabledReason` is `email_undeliverable` when we switched the alert off because email to the user bounced or was reported as spam.

Errors: `400 INVALID_ALERT`, `400 EMPTY_ALERT`, `400 INVALID_COUNTRY`, `400 INVALID_TIMEZONE`, `409 ALERT_LIMIT_REACHED`.

```json
{ "error": "Choose at least one thing to search for", "code": "EMPTY_ALERT" }
```

### `GET /api/seeker/alerts` → 200

`{ "data": [alert, ...] }`, each in the shape above.

### `GET /api/seeker/alerts/:alertId` → 200

`{ "data": alert }`, or `404 ALERT_NOT_FOUND`.

### `PATCH /api/seeker/alerts/:alertId` → 200

Send only what changes. Fields inside `criteria` are merged too; send `null` to clear one. Body `{ "isEnabled": false }` answers the whole alert with `"isEnabled": false, "nextRunAt": null`.

### `DELETE /api/seeker/alerts/:alertId` → 200

```json
{ "data": { "isDeleted": true } }
```

### `POST /api/seeker/alerts/preview` → 200

What the search finds from the last 14 days, without saving it. `matchCount` stops at 500. Body: `{ "criteria": { "keywords": "react", "countryCode": "IN" } }`

```json
{
  "data": {
    "matchCount": 1,
    "jobs": [
      { "id": "6b350f19079d081b2d2cb621", "title": "React Developer", "company": "Acme", "location": "Pune, India", "firstSeenAt": "2026-12-30T14:03:05.502Z" }
    ]
  }
}
```

## Reminder emails (login)

Both are off until the user turns them on. They arrive at 08:00 in the user's time zone, together in one email.

### `GET /api/seeker/alerts/reminder-settings` → 200

```json
{ "data": { "hasClosingSoonReminders": false, "hasFollowUpReminders": false, "timezoneId": null } }
```

### `PUT /api/seeker/alerts/reminder-settings` → 200

Fields left out keep their value. `timezoneId` is needed the first time a reminder is turned on.

```json
{ "hasClosingSoonReminders": true, "hasFollowUpReminders": true, "timezoneId": "Asia/Kolkata" }
```

```json
{ "data": { "hasClosingSoonReminders": true, "hasFollowUpReminders": true, "timezoneId": "Asia/Kolkata" } }
```

## Resume tools (login)

All of them need a parsed resume; without one they answer `400 NO_PROFILE`. Routes marked "consent" also need the `resume_parsing` consent and otherwise answer:

```json
{ "error": "Consent required", "code": "CONSENT_REQUIRED", "purpose": "resume_parsing" }
```

### How AI results arrive

A tool that uses AI answers at once with its rule-based result and an `ai` object:

```json
{ "status": "queued", "taskId": "6b353752adfb3aa148376e09", "result": null, "errorCode": null }
```

| `ai.status` | What the UI does |
|---|---|
| `queued` | Show the rule-based result. Ask `GET /ai-tasks/:taskId` every 2 to 3 seconds. |
| `done` | Show `ai.result`. The same request later answers `done` directly, from the cache. |
| `failed` | Keep the rule-based result. Offer "Try again", which is the same request again. |
| `unavailable` | AI is off. Keep the rule-based result. |
| `limit_reached` | The daily AI limit is used up. |
| `not_needed` | There was nothing to improve (resume fixes only). |

### `GET /api/seeker/career/ai-tasks/:taskId` → 200

`{ "data": ai }` in the shape above, or `404 AI_TASK_NOT_FOUND`.

### `GET /api/seeker/career/ai-usage` → 200

```json
{ "data": { "isAvailable": true, "dailyLimit": 20, "remainingToday": 20 } }
```

### `GET /api/seeker/career/work-countries` and `PUT` → 200

Where the user can work without a visa. `source` is `saved`, `resume_location` (a guess from the resume: ask the user) or `none`. Body for `PUT`: `{ "countryCodes": ["IN"] }`. Error: `400 INVALID_COUNTRY`.

```json
{ "data": { "countryCodes": ["IN"], "source": "saved" } }
```

### `GET /api/seeker/career/jobs/:jobId/match` → 200

Rules only, no AI. There is no score; show `skills.label`. `checks` is sorted worst first, and `blockers` repeats the blocked ones.

- `type`: `country`, `visa`, `experience`, `degree`
- `status`: `blocked` (rules the user out), `check` (the user must judge), `ok`, `unknown` (the job does not say)
- `quote`: the job's own words, when there are any
- `skills.source`: `job_requirements` when the job lists its skills, `job_text` when we found them in the description

```json
{
  "data": {
    "job": { "id": "6b353751673b5e3c41787fd3", "title": "React Developer", "company": "Acme", "location": "Pune, India" },
    "blockers": [],
    "checks": [
      { "type": "experience", "status": "check", "message": "The job asks for 1+ year of experience. Your resume shows 0.", "quote": null },
      { "type": "country", "status": "ok", "message": "You can work in India.", "quote": null },
      { "type": "visa", "status": "ok", "message": "You do not need a visa for this job.", "quote": null },
      { "type": "degree", "status": "ok", "message": "Your resume shows a bachelor's degree or higher.", "quote": "B.Tech in CS" }
    ],
    "skills": {
      "found": ["React", "JavaScript"], "missing": ["TypeScript"], "foundCount": 2, "totalCount": 3,
      "label": "2 of 3 skills", "source": "job_requirements",
      "niceToHave": { "found": [], "missing": ["Docker"], "foundCount": 0, "totalCount": 1 }
    },
    "workCountries": { "countryCodes": ["IN"], "source": "saved" }
  }
}
```

`label` is `null` when the job names no skills. Error: `404 JOB_NOT_FOUND`.

### `POST /api/seeker/career/jobs/:jobId/suggestions` (consent) → 200

`{ "data": { "match": <the match above>, "ai": <ai> } }`. When done, `ai.result` is:

```json
{ "suggestions": [ { "action": "Name React first in the Campus Shop entry.", "reason": "React is the first skill the job asks for." } ] }
```

### `POST /api/seeker/career/resume-fixes` (consent) → 200

Up to 12 weak lines, weakest first. Issue codes: `WEAK_OPENING`, `FIRST_PERSON`, `NO_NUMBER`, `TOO_LONG`.

```json
{
  "data": {
    "lines": [
      {
        "lineId": "experience-0-0", "section": "experience", "text": "Responsible for the billing page in React",
        "entryName": "Web Intern, Zeta",
        "issues": [
          { "code": "WEAK_OPENING", "advice": "Start with what you did: built, wrote, tested, fixed." },
          { "code": "NO_NUMBER", "advice": "If you know a number, add it: users, records, time saved, team size." }
        ]
      }
    ],
    "ai": { "status": "queued", "taskId": "6b353752adfb3aa148376e0a", "result": null, "errorCode": null }
  }
}
```

When done, `ai.result` is below. `rejectedCount` counts rewrites we threw away because they added a fact that is not in the resume.

```json
{
  "rewrites": [ { "lineId": "experience-0-0", "originalText": "Responsible for the billing page in React", "suggestedText": "Built the billing page in React" } ],
  "rejectedCount": 0
}
```

### `POST /api/seeker/career/cold-emails` (consent) → 200

Body: `{ "jobId": "..." }` or `{ "companyName": "Acme" }`, and optionally `"recipientEmail"`. Ten a day.

`recipientSource` is `typed`, `published` (the company's own hiring email) or `null`; with `null` the student fills in the address. JobMesh never sends the email. `draft` is ready to use, and a done `ai.result` has the same fields plus `to`.

If the user edits the text, build the links again: `https://mail.google.com/mail/?view=cm&fs=1&to=&su=&body=` and `mailto:address?subject=&body=`, with every value URL-encoded.

```json
{
  "data": {
    "to": "hr@acme.example",
    "recipientSource": "typed",
    "draft": {
      "subject": "React Developer role: Asha Rao",
      "body": "Hello,\n\nI am Asha Rao, and I would like to apply for the React Developer role at Acme.\n\n...",
      "gmailUrl": "https://mail.google.com/mail/?view=cm&fs=1&to=hr%40acme.example&su=React+Developer+role%3A+Asha+Rao&body=...",
      "mailtoUrl": "mailto:hr@acme.example?subject=React%20Developer%20role%3A%20Asha%20Rao&body=..."
    },
    "ai": { "status": "queued", "taskId": "6b353752adfb3aa148376e0b", "result": null, "errorCode": null },
    "remainingToday": 9
  }
}
```

(`body` and the links are shortened here.) Errors: `400 INVALID_RECIPIENT`, `400 INVALID_COLD_EMAIL`, `429 COLD_EMAIL_LIMIT_REACHED`.

### `GET /api/seeker/career/recruiter-search?companyName=Acme` → 200

A LinkedIn people search to open in a new tab.

```json
{ "data": { "companyName": "Acme", "url": "https://www.linkedin.com/search/results/people/?keywords=%22Acme%22+%28recruiter+OR+%22talent+acquisition%22+OR+%22campus+hiring%22%29" } }
```

### `POST /api/seeker/career/jobs/:jobId/interview-prep` (consent) → 200

`basic` comes from rules at once. Question types: `technical`, `project`, `behavioural`, `company`.

```json
{
  "data": {
    "job": { "id": "6b353751673b5e3c41787fd3", "title": "React Developer", "company": "Acme" },
    "basic": {
      "questions": [
        { "type": "project", "question": "Walk me through Campus Shop.", "howToAnswer": "The problem, your part, one hard decision, and what you would change now." },
        { "type": "technical", "question": "Have you worked with TypeScript?", "howToAnswer": "Be honest. Say what you know that is close to it, and how you would learn it." }
      ],
      "topics": [ { "name": "TypeScript", "isOnResume": false }, { "name": "React", "isOnResume": true } ]
    },
    "ai": { "status": "queued", "taskId": "6b353752adfb3aa148376e0c", "result": null, "errorCode": null }
  }
}
```

(`questions` is shortened here.) A done `ai.result` is `{ "questions": [same shape], "topics": [ { "name": "Docker", "whatToRevise": ["Images"] } ] }`.

## Application tracker (login)

It covers the jobs the user marked as applied. Two stages are new: `assessment` and `withdrawn`. The full list: `applied`, `screening`, `assessment`, `interview`, `offer`, `accepted`, `rejected`, `ghosted`, `withdrawn`. **The current frontend list (`pipeline-stages.ts`) does not know the two new ones yet.**

### `GET /api/seeker/tracker` → 200

Optional: `?stage=interview`, `?followUpDue=true`. Newest first.

```json
{
  "data": {
    "applications": [
      {
        "jobId": "6b353751673b5e3c41787fd3", "jobTitle": "React Developer", "company": "Acme", "location": "Pune, India",
        "applicationUrl": "https://acme.example/apply", "stage": "applied",
        "appliedAt": "2026-12-24T16:54:41.829Z", "stageUpdatedAt": "2026-12-24T16:54:41.829Z",
        "notes": "", "interviewAt": null, "offerDeadlineAt": null,
        "followUp": { "dueAt": "2026-12-29T16:54:41.829Z", "isDue": true, "lastSentAt": null }
      }
    ],
    "stageCounts": { "applied": 1, "screening": 0, "assessment": 0, "interview": 0, "offer": 0, "accepted": 0, "rejected": 0, "ghosted": 0, "withdrawn": 0 },
    "followUpDueCount": 1
  }
}
```

A follow-up is due 5 days after applying or after the last stage change, while the stage is `applied`, `screening` or `assessment`.

### `GET /api/seeker/tracker/:jobId` → 200

One application as above, plus `history`, newest first. Error: `404 APPLICATION_NOT_FOUND`.

### `PATCH /api/seeker/tracker/:jobId` → 200

Any of `stage`, `notes` (up to 5000 characters), `followUpDueAt`, `interviewAt`, `offerDeadlineAt` (ISO date or `null`). If one value is wrong, nothing is saved: `400 INVALID_TRACKER_UPDATE`.

```json
{ "stage": "interview", "notes": "Call with Priya", "interviewAt": "2027-01-08T06:30:00Z" }
```

The answer is the application, with for example:

```json
{
  "stage": "interview", "notes": "Call with Priya", "interviewAt": "2027-01-08T06:30:00.000Z",
  "followUp": { "dueAt": null, "isDue": false, "lastSentAt": null },
  "history": [
    { "at": "2026-12-30T16:54:42.417Z", "type": "date_set", "field": "interviewAt", "value": "2027-01-08T06:30:00.000Z" },
    { "at": "2026-12-30T16:54:42.417Z", "type": "note_saved" },
    { "at": "2026-12-30T16:54:42.417Z", "type": "stage_changed", "from": "applied", "to": "interview" }
  ]
}
```

(Shortened.) History types: `stage_changed`, `note_saved`, `date_set`, `followed_up`. The older `PATCH /api/seeker/me/applied/:jobId/stage` still works and is recorded too.

### `POST /api/seeker/tracker/:jobId/follow-up-draft` → 200

Body optional: `{ "recipientEmail": "hr@acme.example" }`. Answers `{ to, recipientSource, draft }` as in cold emails, without AI and without a limit.

### `POST /api/seeker/tracker/:jobId/followed-up` → 200

The user sent it. Answers the application, no longer due.

## Saved answers (login)

Answers to common application questions, up to 50. Removing or replacing one is by `answerKey`.

### `GET /api/seeker/saved-answers` → 200

```json
{
  "data": {
    "answers": [ { "answerKey": "notice_period", "question": "When can you start?", "answer": "Immediately", "updatedAt": "2026-12-30T16:54:42.494Z" } ],
    "suggestedQuestions": [ { "answerKey": "work_authorization", "question": "Are you allowed to work in this country?" } ]
  }
}
```

(`suggestedQuestions` is shortened: it lists the common questions not answered yet.)

### `PUT /api/seeker/saved-answers/:answerKey` → 200

Body: `{ "answer": "Immediately" }`. A question of the user's own also needs `"question"`. Keys use `a-z`, `0-9` and `_`. Errors: `400 INVALID_SAVED_ANSWER`, `409 SAVED_ANSWER_LIMIT_REACHED`.

### `DELETE /api/seeker/saved-answers/:answerKey` → 200

`{ "data": { "isDeleted": true } }`, or `404 SAVED_ANSWER_NOT_FOUND`.

## Connected apps (login)

Claude, ChatGPT and other assistants the user connected (see "MCP connector" below).

### `GET /api/seeker/connected-apps` → 200

`host` is where the app sends people back to. The app chose `name` itself, so show both.

```json
{
  "data": [
    {
      "id": "6b353ac5d6d249f2b6f8bea4",
      "name": "Claude",
      "host": "claude.ai",
      "scopes": [
        "jobmesh.read",
        "jobmesh.save"
      ],
      "connectedAt": "2026-12-30T17:09:25.497Z",
      "lastRenewedAt": "2026-12-30T17:09:25.524Z"
    }
  ]
}
```

### `DELETE /api/seeker/connected-apps/:id` → 200

`{ "data": { "isDisconnected": true } }`. The app loses access at once. Error: `404 CONNECTED_APP_NOT_FOUND`.

## Unsubscribe (public, signed link)

`GET /api/public/email/unsubscribe?token=...` shows a small page with a button. `POST` to the same address unsubscribes; Gmail and other mail apps call it directly. A bad link answers `400`. The UI does not need to call these.

## Privacy export (login)

### `GET /api/dpdp/export` → 200

Downloads `jobmesh-my-data.json`: everything kept for the signed-in user as a seeker.

```json
{
  "generatedAt": "2026-12-30T14:03:05.675Z",
  "account": {
    "name": "Asha Rao", "email": "seeker1@example.com",
    "appliedJobs": [], "comeBackTo": [], "dismissedJobs": [],
    "emailPreferences": { "hasClosingSoonReminders": true, "hasFollowUpReminders": true, "timezoneId": "Asia/Kolkata", "nextReminderAt": "2026-12-31T02:30:00.000Z" }
  },
  "jobAlerts": [], "alertAndReminderEmails": [], "itemsAlreadyEmailed": [], "applicationTracker": [],
  "savedAnswers": [], "aiRequests": [], "dailyUsage": [], "connectedApps": []
}
```

The emailed export (`/api/public/dpdp/export`) now carries the same object as `seekerAccount`, or `null` when the address has no seeker account.

## Webhooks (called by providers, not by the UI)

- `POST /api/public/webhooks/ses`: Amazon SNS messages about SES bounces and complaints. `200` when handled, `403` when the signature or topic is wrong, `503` when `AWS_SES_SNS_TOPIC_ARN` is not set.
- `POST /api/public/webhooks/resend`: unchanged address. Permanent bounces and complaints now also stop further email to that address.

## MCP connector (called by assistants, not by the UI)

Users add this address in Claude or ChatGPT: **`https://api.jobmesh.in/mcp`** (`PUBLIC_API_URL` + `/mcp`). A help page only needs that address and one sentence: "Add a custom connector, then sign in to JobMesh when asked."

| Tool | Title | Login | Hints |
|---|---|---|---|
| `search_jobs` | Search jobs | no | read-only |
| `get_job` | Get a job | no | read-only |
| `list_companies` | List companies | no | read-only |
| `match_my_resume` | Match my resume to a job | `jobmesh.read` | read-only |
| `list_my_applications` | List my applications | `jobmesh.read` | read-only |
| `save_job` | Save a job | `jobmesh.save` | writes, not destructive, safe to repeat |

- Every job and company in an answer has its JobMesh `url`.
- Inputs are strict: unknown fields and values out of range are refused.
- Pages are small: up to 10 jobs, 25 companies or 25 applications. `hasMore` says whether there is another page.
- Notes, contact details and resume text are never sent.

### Example: `POST /mcp`

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "search_jobs",
    "arguments": {
      "keywords": "react",
      "countryCode": "IN",
      "limit": 1
    }
  }
}
```

`result.structuredContent` of the answer (`content[0].text` holds the same as text):

```json
{
  "jobs": [
    {
      "id": "6b353ac5d6d249f2b6f8bea2",
      "title": "React Developer",
      "company": "Acme",
      "location": "Pune, India",
      "workMode": "Remote",
      "type": null,
      "postedOn": "2026-12-30",
      "url": "https://jobmesh.in/jobs/6b353ac5d6d249f2b6f8bea2"
    }
  ],
  "page": 1,
  "hasMore": false
}
```

`get_job`:

```json
{
  "id": "6b353ac5d6d249f2b6f8bea2",
  "title": "React Developer",
  "isOpen": true,
  "company": "Acme",
  "location": "Pune, India",
  "countryCodes": [
    "IN"
  ],
  "isRemote": true,
  "isEntryLevel": true,
  "offersVisa": null,
  "type": null,
  "closesOn": null,
  "skills": [
    "React",
    "JavaScript",
    "TypeScript"
  ],
  "minimumExperienceYears": 1,
  "education": null,
  "description": "Build pages in React with a small team. You know JavaScript and have shipped a project.",
  "isDescriptionShortened": false,
  "url": "https://jobmesh.in/jobs/6b353ac5d6d249f2b6f8bea2"
}
```

`list_companies`:

```json
{
  "companies": [
    {
      "name": "Acme",
      "openJobs": 1,
      "cities": [
        "Pune"
      ],
      "url": "https://jobmesh.in/company/acme"
    }
  ],
  "page": 1,
  "hasMore": false
}
```

`match_my_resume`:

```json
{
  "job": {
    "id": "6b353ac5d6d249f2b6f8bea2",
    "title": "React Developer",
    "company": "Acme",
    "url": "https://jobmesh.in/jobs/6b353ac5d6d249f2b6f8bea2"
  },
  "skillsLabel": "2 of 3 skills",
  "skillsFound": [
    "React",
    "JavaScript"
  ],
  "skillsMissing": [
    "TypeScript"
  ],
  "blockers": [],
  "thingsToCheck": [
    {
      "type": "country",
      "status": "check",
      "message": "The job is in India. Add the countries you can work in to check this."
    },
    {
      "type": "experience",
      "status": "check",
      "message": "The job asks for 1+ year of experience. Your resume shows 0."
    }
  ]
}
```

`save_job`:

```json
{
  "isSaved": true,
  "wasAlreadySaved": false,
  "title": "React Developer",
  "url": "https://jobmesh.in/jobs/6b353ac5d6d249f2b6f8bea2"
}
```

`list_my_applications`:

```json
{
  "applications": [
    {
      "jobId": "6b353ac5d6d249f2b6f8bea2",
      "title": "React Developer",
      "company": "Acme",
      "stage": "applied",
      "appliedOn": "2026-12-24",
      "isFollowUpDue": true,
      "url": "https://jobmesh.in/jobs/6b353ac5d6d249f2b6f8bea2"
    }
  ],
  "totalCount": 1,
  "page": 1,
  "hasMore": false
}
```

### Answers other than 200

| Status | When |
|---|---|
| `401` + `WWW-Authenticate` | A login tool without a token, or a token that has expired. The app then starts the sign-in. |
| `403` | The token lacks the scope, or a foreign website called |
| `405` | `GET` and `DELETE`: the server keeps no sessions |
| `429` | More than 60 calls a minute for one user, or 300 for one address |
| `503` | Switched off with the feature flag `mcpEnabled` |

### Sign-in

OAuth 2.1 with PKCE (S256), public clients, no secrets. Apps find everything through `/.well-known/oauth-protected-resource/mcp`.

| Address | Use |
|---|---|
| `POST /oauth/register` | The app registers itself. Unused apps are deleted after a day. |
| `GET /oauth/authorize` | The page "Connect ... to JobMesh?". Without a login it links to `/login` first. |
| `POST /oauth/token` | Code or refresh token for new tokens. Access lasts 1 hour, refresh 60 days since last use. |
| `POST /oauth/revoke` | The app disconnects itself |
