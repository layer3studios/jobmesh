# All new routes

For building the UI. Examples are real answers of the backend on a test database, from small
scrapes of 30 and 31 December 2026 (5 companies per source). Long texts and lists are shortened with `…`.

**What the UI still needs**

1. A Cancel button for account deletion, with the date from `cancellableUntil`.
2. In the admin panel, a confirmation step when `fulfil` answers `ERASURE_WAITING_PERIOD`.
3. The tracker stages `assessment` and `withdrawn` in `pipeline-stages.ts`.
4. The credit "City data © GeoNames, CC BY 4.0", linked to https://www.geonames.org/, wherever cities or
   the map are shown.
5. "Not stated" for `unknown` and null. Never show them as yes or no.

**Common rules**

- "Seeker" routes need the cookie `tj_token`, admin routes `jm_admin_token`. Without it: `401`.
- Errors are `{ "error": "message to show", "code": "STABLE_CODE" }`; some have no `code`. Outside
  production they also carry a `stack`, which the UI should ignore.
- Most new routes answer `{ "data": … }`. The job feed, its filter choices, the job page and the
  privacy routes answer without `data`, as before.
- An id that belongs to someone else answers `404`, the same as an id that does not exist.
- Dates are ISO 8601 in UTC.

## List

| Route | Login | For |
|---|---|---|
| `GET /api/seeker/jobs` | no | job feed with filters |
| `GET /api/seeker/jobs/:id` | no | one job with its facts |
| `GET /api/seeker/jobs/facets` | no | filter choices with counts |
| `GET /api/public/opportunities` | no | research programmes, fellowships, portals |
| `GET /api/public/explore/map` | no | jobs map: countries, cities, companies |
| `GET /api/public/explore/companies/:companyKey` | no | company page |
| `GET /api/public/explore/yc-companies` | no | Y Combinator companies |
| `GET /api/public/explore/funded-startups` | no | funding rounds |
| `GET /api/public/explore/salaries` | no | stated pay by role and country |
| `GET, POST /api/seeker/alerts` | seeker | saved searches |
| `GET, PATCH, DELETE /api/seeker/alerts/:alertId` | seeker | one saved search |
| `POST /api/seeker/alerts/preview` | seeker | what a search finds now |
| `GET, PUT /api/seeker/alerts/reminder-settings` | seeker | reminder emails |
| `GET, PUT /api/seeker/career/work-countries` | seeker | where the user may work |
| `GET /api/seeker/career/jobs/:jobId/match` | seeker | resume match |
| `POST /api/seeker/career/jobs/:jobId/suggestions` | seeker + consent | AI suggestions |
| `POST /api/seeker/career/resume-fixes` | seeker + consent | weak resume lines |
| `POST /api/seeker/career/cold-emails` | seeker + consent | cold email draft |
| `POST /api/seeker/career/jobs/:jobId/interview-prep` | seeker + consent | interview questions |
| `GET /api/seeker/career/recruiter-search` | seeker | LinkedIn search link |
| `GET /api/seeker/career/ai-tasks/:taskId` | seeker | AI result |
| `GET /api/seeker/career/ai-usage` | seeker | AI uses left today |
| `GET /api/seeker/tracker` | seeker | application tracker |
| `GET, PATCH /api/seeker/tracker/:jobId` | seeker | one application |
| `POST /api/seeker/tracker/:jobId/follow-up-draft` | seeker | follow-up email draft |
| `POST /api/seeker/tracker/:jobId/followed-up` | seeker | mark as followed up |
| `GET /api/seeker/saved-answers` | seeker | saved answers |
| `PUT, DELETE /api/seeker/saved-answers/:answerKey` | seeker | one saved answer |
| `GET /api/seeker/connected-apps` | seeker | Claude, ChatGPT and others |
| `DELETE /api/seeker/connected-apps/:id` | seeker | disconnect one |
| `GET /api/dpdp/export` | seeker | download my data |
| `GET, POST /api/dpdp/rights-requests` | seeker | ask for deletion |
| `POST /api/dpdp/rights-requests/:id/cancel` | seeker | cancel the deletion |
| `/api/admin/opportunities` | admin | manage programmes |
| `/api/admin/funded-startups` | admin | manage funding rounds |
| `POST /api/admin/dpdp/rights-requests/:id/fulfil` | admin | delete an account now |
| `POST /api/admin/dpdp/rights-requests/fulfil-all` | admin | delete all that waited 7 days |
| `GET, POST /api/public/email/unsubscribe` | signed link | not for the UI |
| `POST /api/public/webhooks/ses` | provider | not for the UI |
| `/mcp, /oauth/*, /.well-known/*` | OAuth | not for the UI |

# Public

## GET /api/seeker/jobs

The job feed. Public. Filters run in the database across all open jobs.

| Parameter | Values | Meaning |
|---|---|---|
| `page`, `limit` | numbers, limit at most 50 | |
| `sort` | `newest` (default), `entry-level`, `relevance` | `entry-level`: yes first, then unknown, then no; newest first inside each. `relevance` is the default when `search` is used. A search that matches more than 5,000 jobs is shown newest first |
| `search` | text | title, company, skills, department, place |
| `newThisWeek` | `true` | posted in the last 7 days |
| `date` | `24h`, `3d`, `7d`, `30d` | |
| `country` | `IN` or `IN,US` | two-letter codes (`UK` is read as `GB`) |
| `city` | `Pune` or `Pune,Mumbai` | other spellings work: `Bangalore` finds Bengaluru. With `country`, both must hold for the same place |
| `workMode` | `remote`, `hybrid`, `on-site`, `unknown` | several allowed |
| `whoCanApply` | `IN`, `worldwide`, `unknown` | a country also returns jobs open to everyone |
| `visaSponsorship` | `yes`, `no`, `unknown` | several allowed |
| `entryLevel` | `yes`, `no`, `unknown` | several allowed. `yes,unknown` hides only jobs that clearly need experience |
| `opportunityType` | `job`, `internship`, `apprenticeship`, `research` | several allowed |
| `payCurrency` | `USD` | only jobs that state pay in this currency |
| `payMin`, `payMax` | yearly amounts | need `payCurrency`. A job matches when its range overlaps |
| `company`, `roleCategory`, `experienceBand`, `techStack` | as before | |

An unknown value gives a 400 with a message, for example
`{"error":"workMode must be one of: remote, hybrid, on-site, unknown"}`.

The older parameters still work: `locations`, `workplace`, `remote=true`, `entryLevel=true`,
`salaryMin` and `salaryMax` (lakh rupees per year).

Example: `GET /api/seeker/jobs?country=GB&payCurrency=GBP&limit=1`

```json
{
  "jobs": [
    {
      "_id": "6b362709adfb3aa14837ef3a",
      "ApplicationURL": "https://jobs.lever.co/jobgether/0deea567-34e6-45c4-abf6-1e139dd70c68",
      "Company": "Jobgether",
      "ContractType": "Full-time",
      "Department": "Sales",
      "DescriptionPlain": "This position is listed on behalf of a partner company, who manages all applications and next steps. Our partn…",
      "DirectApplyURL": "https://jobs.lever.co/jobgether/0deea567-34e6-45c4-abf6-1e139dd70c68/apply",
      "JobTitle": "Senior Sales Engineer",
      "Location": "UK",
      "PostedDate": "2026-12-31T08:10:38.962Z",
      "applyCountryCodes": ["GB"],
      "applyQuote": "UK",
      "applyScope": "countries",
      "autoTags": {"techStack": ["Azure"], "roleCategory": "Security", "…": "…"},
      "city": null,
      "closesAt": null,
      "closesAtQuote": null,
      "companyKey": "jobgether",
      "countryCode": "GB",
      "entryLevel": "no",
      "entryLevelQuote": "Senior Sales Engineer",
      "listedAt": "2026-12-31T08:10:38.962Z",
      "locationQuote": "UK",
      "opportunityType": "job",
      "payCurrency": "GBP",
      "payMaximum": 174000,
      "payMinimum": 116000,
      "payPeriod": "year",
      "payQuote": "Competitive on-target earnings (OTE) ranging from £116,000 to £174,000, depending on qualifications, experienc…",
      "payYearlyMaximum": 174000,
      "payYearlyMinimum": 116000,
      "places": [{"countryCode": "GB", "city": null}],
      "visaSponsorship": "unknown",
      "visaSponsorshipQuote": null,
      "workMode": "remote",
      "workModeQuote": "Workplace: remote"
    }
  ],
  "totalJobs": 15,
  "totalPages": 15,
  "currentPage": 1,
  "companies": ["Activate Interactive Pte Ltd", "Airbnb", "Airtable", "…"]
}
```

### The facts on a job

Rules read them from the posting. Nothing is guessed: when the posting does not say, the
value is `unknown` (or null) and the quote is null. Show the quote next to the answer.

| Field | Values | Quote |
|---|---|---|
| `places` | every place, with the city's coordinates; main one also in `countryCode` and `city`. A null country means the city name exists in several countries ("Cambridge") | `locationQuote` |
| `workMode` | `remote`, `hybrid`, `on-site`, `unknown` | `workModeQuote` |
| `applyScope` | `countries` (see `applyCountryCodes`), `worldwide`, `unknown` | `applyQuote` |
| `visaSponsorship` | `yes`, `no`, `unknown` | `visaSponsorshipQuote` |
| `entryLevel` | `yes`, `no`, `unknown`. Two or more required years is a no | `entryLevelQuote` |
| `opportunityType` | `job`, `internship`, `apprenticeship`, `research` | |
| `closesAt` | the closing date the posting states, or null. Most state none: show nothing then | `closesAtQuote` |
| `pay…` | as stated (`payMinimum`, `payMaximum`, `payPeriod`) and per year (`payYearly…`) | `payQuote` |

An office job in Pune has `applyScope: "unknown"`, not "India only": the posting may accept
people who would move there.

`GET /api/seeker/jobs/:id` returns the same fields plus the full description.

## GET /api/seeker/jobs/facets

The choices for the filters, with how many open jobs each has. A count is always the number
of jobs its filter returns. Cached for 30 minutes.

```json
{
  "techStack": [{"tag": "Python", "count": 253}, {"tag": "Kubernetes", "count": 145}, "…"],
  "cities": [
    {"city": "New York", "countryCode": "US", "count": 175},
    {"city": "San Francisco", "countryCode": "US", "count": 165},
    "…"
  ],
  "countries": [
    {"countryCode": "US", "name": "United States", "count": 513},
    {"countryCode": "CA", "name": "Canada", "count": 108},
    "…"
  ],
  "workModes": [
    {"value": "remote", "count": 585},
    {"value": "hybrid", "count": 118},
    {"value": "unknown", "count": 105},
    {"value": "on-site", "count": 47}
  ],
  "applyScopes": [{"value": "countries", "count": 590}, {"value": "unknown", "count": 263}, {"value": "worldwide", "count": 2}],
  "visaSponsorship": [{"value": "unknown", "count": 837}, {"value": "no", "count": 17}, {"value": "yes", "count": 1}],
  "entryLevels": [{"value": "no", "count": 629}, {"value": "unknown", "count": 191}, {"value": "yes", "count": 35}],
  "opportunityTypes": [{"value": "job", "count": 834}, {"value": "internship", "count": 21}]
}
```

## GET /api/public/opportunities

Research programmes, fellowships and government portals, added by an admin from the official
page. Only entries that are open and whose deadline has not passed, soonest deadline first,
then those without a deadline. Not paged: it is a short list. May be cached for 5 minutes.

Internships, apprenticeships and research jobs from company boards are in the job feed:
`GET /api/seeker/jobs?opportunityType=internship`.

| Query | Meaning |
|---|---|
| `opportunityType` | `job`, `internship`, `apprenticeship`, `research` (comma separated) |
| `kind` | `research-programme`, `fellowship`, `internship-programme`, `government-portal` (comma separated) |
| `country` | where it takes place, such as `CH,US` |
| `applyFrom` | one country: programmes the official page opens to it, or to everyone |

`applyFrom` leaves out programmes with `applyScope: "unknown"`, so tell the visitor that more
may be open to them. An unknown value is a 400.

`GET /api/public/opportunities?applyFrom=IN&opportunityType=research`

```json
{
  "data": {
    "opportunities": [
      {
        "_id": "6b353da8b2ae0bc52e5db89d",
        "title": "CERN Summer Student Programme 2027",
        "organization": "CERN",
        "kind": "research-programme",
        "opportunityType": "research",
        "officialUrl": "https://careers.cern/jobs/cern-summer-student-programme-2026-member-and-non-member-state/",
        "summary": "About two months on site in Geneva from June 2027, working in a research or technical team, with lectures. Pays 94 CHF net per calendar day, health insurance and, depending on your situation, travel.",
        "eligibility": "Bachelor's or Master's students in physics, engineering, computer science or a related field, with at least 6 semesters completed by the start of the summer. Good English. Not for PhD candidates or past summer students. Open to member and non-member states.",
        "countryCodes": ["CH"],
        "isRemote": false,
        "applyScope": "worldwide",
        "applyCountryCodes": [],
        "opensAt": null,
        "deadlineAt": "2027-01-21T22:59:00.000Z",
        "deadlineNote": null,
        "lastCheckedAt": "2026-12-30T00:00:00.000Z",
        "status": "open",
        "createdAt": "2026-12-30T17:21:44.686Z",
        "updatedAt": "2026-12-30T17:21:44.686Z"
      }
    ]
  }
}
```

`opportunityType` is null when the programme is none of the four: Google says Summer of Code is
not an internship. When there is no `deadlineAt`, show `deadlineNote`. `opensAt` in the future
means applications have not started. Show `lastCheckedAt` next to the official link.

## GET /api/public/explore/map

The jobs map, in three steps. Open jobs only, cached for 30 minutes. A job in two cities counts
once in each, and once in their country. Any page that shows it must credit the coordinates:
"City data © GeoNames, CC BY 4.0", linked to https://www.geonames.org/.

**1. Countries:** `GET /api/public/explore/map`. The coordinates are where the country's people
live on average, for its marker.

```json
{
  "data": {
    "countries": [
      {
        "countryCode": "US",
        "name": "United States",
        "latitude": 37.3327,
        "longitude": -93.7851,
        "openJobs": 513,
        "entryLevelJobs": 29
      },
      {
        "countryCode": "CA",
        "name": "Canada",
        "latitude": 46.3946,
        "longitude": -87.6627,
        "openJobs": 108,
        "entryLevelJobs": 3
      }
    ]
  }
}
```

**2. Cities:** `GET /api/public/explore/map?country=IN`. `jobsWithoutCity` counts jobs that name
the country and no city, such as "Remote, India".

```json
{
  "data": {
    "country": {"countryCode": "IN", "name": "India", "latitude": 21.1008, "longitude": 78.3993},
    "cities": [
      {"city": "Bengaluru", "latitude": 12.9719, "longitude": 77.5937, "openJobs": 46, "entryLevelJobs": 3},
      {"city": "Ahmedabad", "latitude": 23.0258, "longitude": 72.5873, "openJobs": 1, "entryLevelJobs": 0}
    ],
    "jobsWithoutCity": 39
  }
}
```

**3. Companies:** `GET /api/public/explore/map?country=IN&city=Bengaluru`, at most 200, the most
jobs first. Other spellings work too ("Bangalore"). The jobs themselves are
`GET /api/seeker/jobs?country=IN&city=Bengaluru`.

```json
{
  "data": {
    "country": {"countryCode": "IN", "name": "India", "latitude": 21.1008, "longitude": 78.3993},
    "city": "Bengaluru",
    "companyCount": 8,
    "companies": [
      {"companyKey": "meesho", "companyName": "Meesho", "openJobs": 22, "entryLevelJobs": 0},
      {"companyKey": "gitlab", "companyName": "Gitlab", "openJobs": 11, "entryLevelJobs": 0}
    ]
  }
}
```

Two cities with one name in one country, such as Springfield, are two markers but one name:
step 3 lists the companies of both.

## GET /api/public/explore/companies/:companyKey

One company. The key comes from the map or from `companyKey` on a job card; the plain name works
too. 404 with the code `COMPANY_NOT_FOUND` when nothing is known. Cached for 30 minutes.

```json
{
  "data": {
    "company": {
      "companyKey": "supabase",
      "companyName": "Supabase",
      "openJobs": 35,
      "entryLevelJobs": 0,
      "countries": [{ "countryCode": "US", "name": "United States", "openJobs": 2 }, { "countryCode": "GB", "name": "United Kingdom", "openJobs": 1 }],
      "cities": [{ "city": "London", "openJobs": 1 }, { "city": "New York", "openJobs": 1 }],
      "opportunityTypes": [{ "opportunityType": "job", "openJobs": 35 }],
      "latestJobs": [
        { "_id": "6b35426badfb3aa14837b02e", "JobTitle": "Senior Product Designer", "city": null, "countryCode": null, "entryLevel": "no", "listedAt": "2026-12-21T17:28:47.079Z", "opportunityType": "job", "workMode": "remote" }
      ],
      "hiringTrend": {
        "direction": "unknown",
        "newJobsLast4Weeks": 4,
        "newJobsPrevious4Weeks": 9,
        "weeks": [{ "weekEndsAt": "2026-11-11T17:43:38.346Z", "newJobs": 2 }, "… eight weeks, oldest first"]
      },
      "yc": {
        "slug": "supabase", "name": "Supabase", "ycUrl": "https://www.ycombinator.com/companies/supabase", "website": "https://supabase.com",
        "oneLiner": "Build in a weekend. Scale to millions.", "batch": "Summer 2020", "status": "Active", "stage": "Growth",
        "industry": "B2B", "teamSize": 120, "locations": "Singapore, Singapore; Remote", "isHiring": false
      },
      "fundingRounds": [],
      "hiringEmails": []
    }
  }
}
```

- `latestJobs` has at most five, `countries` and `cities` at most ten.
- `hiringTrend.direction` is `growing`, `steady`, `slowing` or `unknown`. It stays `unknown` until
  we have watched the company for eight weeks: jobs that closed before that were never seen.
- `yc` is null unless the company is proven to be that YC company. Link to `ycUrl`.
- `fundingRounds` has the entries described below.
- `hiringEmails`: `[{ "email", "quote", "sourceType", "sourceUrl", "lastSeenAt" }]`. `sourceType`
  is `job-post` or `company-site`. Always show `sourceUrl`.

## GET /api/public/explore/yc-companies

Y Combinator companies by name, 20 per page: `?country=IN`, `?isHiring=true` (YC says so),
`?hasJobBoard=true` (their jobs are in our feed), `?page=2`.

```json
{
  "data": {
    "companies": [
      {
        "companyKey": "adalatai",
        "slug": "adalat-ai",
        "batch": "Fall 2026",
        "countryCodes": [
          "IN"
        ],
        "industry": "Government",
        "isHiring": true,
        "locations": "Bengaluru, KA, India; Remote",
        "name": "Adalat AI",
        "oneLiner": "AI OS transforming courts, accelerating justice",
        "stage": "Early",
        "status": "Active",
        "tags": [
          "GovTech",
          "Nonprofit",
          "Legal",
          "NLP",
          "AI"
        ],
        "teamSize": 80,
        "website": "https://adalat.ai/",
        "ycUrl": "https://www.ycombinator.com/companies/adalat-ai",
        "hasJobBoard": false
      }
    ],
    "totalCompanies": 50,
    "totalPages": 3,
    "currentPage": 1
  }
}
```

The company page is `/api/public/explore/companies/{companyKey}`.

## GET /api/public/explore/funded-startups

Funding rounds an admin entered, newest first, 20 per page: `?country=IN`, `?page=2`. The
collection starts empty; this example is a test entry.

```json
{
  "data": {
    "startups": [
      {
        "_id": "6b3542c7fc13476bbb1d85d8",
        "companyName": "Example Labs",
        "companyKey": "examplelabs",
        "website": null,
        "countryCodes": ["IN"],
        "roundType": "seed",
        "amount": 2500000,
        "currency": "USD",
        "announcedAt": "2026-11-03T00:00:00.000Z",
        "sourceUrl": "https://example.com/blog/seed",
        "sourceName": "Example Labs blog",
        "createdAt": "2026-12-30T17:43:35.858Z",
        "updatedAt": "2026-12-30T17:43:35.858Z"
      }
    ],
    "totalStartups": 1,
    "totalPages": 1,
    "currentPage": 1
  }
}
```

## GET /api/public/explore/salaries

Yearly pay by role and country, only from postings that state their pay. Filters: `?country=US`,
`?role=Backend` (the feed's `roleCategory`), `?entryLevel=yes`. Cached for an hour.

```json
{
  "data": {
    "salaries": [
      {
        "roleCategory": "DevOps/SRE",
        "countryCode": "US",
        "countryName": "United States",
        "currency": "USD",
        "typicalMinimum": 150900,
        "typicalMaximum": 244350,
        "median": 207455,
        "lowerQuarter": 151250,
        "upperQuarter": 241125,
        "sampleSize": 50,
        "companyCount": 8
      }
    ],
    "minimumSampleSize": 5
  }
}
```

`typicalMinimum` and `typicalMaximum` are the medians of what postings state as their lowest and
highest pay. `median`, `lowerQuarter` and `upperQuarter` are taken over the middle of each range.
Groups with fewer than five postings are left out. Always show `sampleSize`. Hourly and monthly
pay is converted to a full year, so an internship's figure is a rate, not what the intern earns.

# Seeker

## Job alerts (login)

An alert is a saved search. It sends nothing until `isEnabled` is `true`. A user can save 10.

| Field | Values |
|---|---|
| `criteria.keywords` | Up to 120 characters. Every word must match. A comma means "or". |
| `criteria.countryCode` | Two-letter code, such as `IN` |
| `criteria.city` | Text |
| `criteria.workMode` | `remote`, `hybrid`, `on-site` |
| `criteria.opportunityType` | `job`, `internship`, `apprenticeship`, `research` |
| `criteria.isEntryLevelOnly` | `true`: only jobs that say they are entry-level |
| `criteria.isVisaSponsoredOnly` | `true`: only jobs that say they sponsor a visa |
| `criteria.canApplyFrom` | Two-letter code: only jobs that say people there, or everyone, may apply |
| `frequency` | `daily` (default) or `weekly` |
| `weekday` | 1 (Monday, default) to 7 (Sunday). Used when weekly. |
| `sendHour` | 0 to 23, default 8, in the user's time zone |
| `timezoneId` | Required. Send `Intl.DateTimeFormat().resolvedOptions().timeZone`. |
| `name` | Optional. Written from the search when left out. |

At least one criterion is needed. Every filter keeps only jobs that state the wanted answer, so a job
that does not say is never sent as if it did. Tell the user that such jobs are left out.

### `POST /api/seeker/alerts` → 201

```json
{
  "criteria": {
    "keywords": "react, node",
    "countryCode": "IN",
    "workMode": "remote",
    "isEntryLevelOnly": true,
    "isVisaSponsoredOnly": false,
    "canApplyFrom": "IN"
  },
  "frequency": "weekly",
  "weekday": 1,
  "sendHour": 8,
  "timezoneId": "Asia/Kolkata",
  "isEnabled": true
}
```

```json
{
  "data": {
    "id": "6b362717334699e245f11032",
    "name": "react, node · entry level · remote · IN · open to IN",
    "criteria": {
      "keywords": "react, node",
      "countryCode": "IN",
      "city": null,
      "workMode": "remote",
      "opportunityType": null,
      "isEntryLevelOnly": true,
      "isVisaSponsoredOnly": false,
      "canApplyFrom": "IN"
    },
    "frequency": "weekly",
    "timezoneId": "Asia/Kolkata",
    "sendHour": 8,
    "weekday": 1,
    "isEnabled": true,
    "disabledReason": null,
    "nextRunAt": "2027-01-04T02:30:00.000Z",
    "lastRunAt": null,
    "createdAt": "2026-12-31T09:57:43.358Z",
    "updatedAt": "2026-12-31T09:57:43.358Z"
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

What the search finds from the last 14 days, without saving it. `matchCount` stops at 500 and `jobs` has at most five. In `facts`, null means the job does not say. Body: `{ "criteria": { "keywords": "react", "countryCode": "IN" } }`

```json
{
  "data": {
    "matchCount": 38,
    "jobs": [
      {
        "id": "6b36270badfb3aa14837ef80",
        "title": "Analystics Engineer",
        "company": "Mellow Sleep",
        "location": "India",
        "firstSeenAt": "2026-12-31T09:57:31.504Z",
        "facts": {
          "countryCodes": ["IN"],
          "workMode": "remote",
          "isRemote": true,
          "whoCanApply": ["IN"],
          "whoCanApplyQuote": "India",
          "offersVisa": null,
          "visaQuote": null,
          "isEntryLevel": null,
          "entryLevelQuote": null,
          "opportunityType": "job",
          "closesAt": null,
          "closesAtQuote": null
        }
      }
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
    "job": {
      "id": "6b362709adfb3aa14837eecd",
      "title": "Lead .NET Full-Stack Engineer",
      "company": "Jobgether",
      "location": "Netherlands"
    },
    "blockers": [
      {
        "type": "country",
        "status": "blocked",
        "message": "Only people in Netherlands can apply.",
        "quote": "Netherlands"
      },
      {
        "type": "experience",
        "status": "blocked",
        "message": "The job asks for 5+ years of experience. Your resume shows 0.",
        "quote": "5+ years"
      }
    ],
    "checks": [
      {
        "type": "country",
        "status": "blocked",
        "message": "Only people in Netherlands can apply.",
        "quote": "Netherlands"
      },
      {
        "type": "experience",
        "status": "blocked",
        "message": "The job asks for 5+ years of experience. Your resume shows 0.",
        "quote": "5+ years"
      },
      {"type": "visa", "status": "unknown", "message": "Not checked.", "quote": null},
      {
        "type": "degree",
        "status": "unknown",
        "message": "The job does not ask for a specific degree.",
        "quote": null
      }
    ],
    "skills": {
      "found": ["Node.js", "React"],
      "missing": ["AWS", "Docker", "Kubernetes", "OpenAI"],
      "foundCount": 2,
      "totalCount": 6,
      "label": "2 of 6 skills",
      "source": "job_text",
      "niceToHave": {"found": [], "missing": [], "foundCount": 0, "totalCount": 0}
    },
    "workCountries": {"countryCodes": ["IN"], "source": "saved"}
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
    "publishedContact": null,
    "draft": {
      "subject": "Analystics Engineer role: Test Student",
      "body": "Hello,\n\nI am Test Student, and I would like to apply for the Analystics Engineer role at M…",
      "gmailUrl": "https://mail.google.com/mail/?view=cm&fs=1&to=hr%40acme.example&su=Analystics+En…",
      "mailtoUrl": "mailto:hr@acme.example?subject=Analystics%20Engineer%20role%3A%20Test%20Student&…"
    },
    "ai": {"status": "unavailable", "taskId": null, "result": null, "errorCode": null},
    "remainingToday": 7
  }
}
```

`publishedContact` is null unless the address is `published`. Then it says where the company
published it, so show the link next to the address:

```json
{ "quote": "Send your CV to jobs@acme.example", "sourceType": "company-site", "sourceUrl": "https://acme.example/careers", "lastSeenAt": "2026-12-30T00:00:00.000Z" }
```

(That one is a made-up address; `body` and the links above are shortened.) Errors: `400 INVALID_RECIPIENT`, `400 INVALID_COLD_EMAIL`, `429 COLD_EMAIL_LIMIT_REACHED`.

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

## Privacy: export and account deletion (login)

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

### `POST /api/dpdp/rights-requests` → 201, or 200 when one is already open

Body: `{ "requestType": "erasure" }`. Alert and reminder emails stop at once. The account is deleted
by the first nightly run after 7 days, if the flag `erasureCronEnabled` is on, or by an admin.

```json
{
  "request": {
    "id": "6b362765334699e245f11041",
    "requestType": "erasure",
    "contactEmail": "student@example.com",
    "description": "",
    "status": "submitted",
    "submittedAt": "2026-12-31T09:59:01.292Z",
    "dueBy": "2027-03-31T09:59:01.292Z",
    "fulfilledAt": null,
    "cancellableUntil": "2027-01-07T09:59:01.292Z",
    "cancelledAt": null,
    "createdAt": "2026-12-31T09:59:01.292Z"
  }
}
```

### `GET /api/dpdp/rights-requests` → 200

`{ "requests": [request, …] }`, newest first. Show a Cancel button while `status` is `submitted` and
`cancellableUntil` is in the future.

### `POST /api/dpdp/rights-requests/:id/cancel` → 200

The same request with `"status": "cancelled"` and `cancelledAt`. Emails the user had switched on work
again. `404` when it is not theirs, and otherwise:

```json
{"error": "This request can no longer be cancelled", "code": "NOT_CANCELLABLE"}
```

# Admin

## /api/admin/opportunities

Admin session required. Every change is written to the audit log.

| Route | Does |
|---|---|
| `GET /?status=open` or `expired` | all entries, the longest unchecked first |
| `POST /` | add one (201) |
| `PATCH /:id` | change the fields sent; `null` clears one |
| `POST /:id/expire` | hide it |
| `POST /:id/reopen` | show it again and mark it checked today |
| `POST /:id/checked` | "the official page still says this": sets `lastCheckedAt` to now |

An entry past its deadline is hidden from visitors by itself but keeps the status `open`.
Required on creation: `title`, `organization`, `kind`, `officialUrl` (https), `summary`,
`eligibility`. A date without a time, such as `2027-02-01`, means the end of that day in UTC.
One entry is returned as `{ "data": { "opportunity": { … } } }`, with the fields above plus
`createdBy` and `updatedBy`. An unknown id is a 404 with the code `OPPORTUNITY_NOT_FOUND`.

`POST /api/admin/opportunities` with bad input answers 400, one message per field:

```json
{
  "error": "Some fields need fixing",
  "code": "INVALID_FIELDS",
  "details": {
    "organization": "Required",
    "kind": "Must be one of: research-programme, fellowship, internship-programme, government-portal",
    "officialUrl": "Must be a link that starts with https://",
    "summary": "Required",
    "eligibility": "Required"
  }
}
```

## /api/admin/funded-startups

Admin session required. Every change is written to the audit log. The list is the public one.

| Route | Does |
|---|---|
| `POST /` | add a round (201), answers `{ "data": { "startup": { … } } }` |
| `PATCH /:id` | change the fields sent |
| `DELETE /:id` | remove it, answers `{ "data": { "deleted": true } }` |

Required: `companyName`, `roundType` (`pre-seed`, `seed`, `series-a`, `series-b`, `series-c`,
`series-d-or-later`, `grant`, `debt`, `other`), `amount`, `currency`, `announcedAt`, `sourceUrl`,
`sourceName`. Optional: `website`, `countryCodes`. Bad input is the same 400 as for opportunities.
Links to Crunchbase, PitchBook, Tracxn, CB Insights and Dealroom are refused, because their data
may not be reused commercially. An unknown id is a 404 with the code `FUNDED_STARTUP_NOT_FOUND`.

## Admin: account deletion

Admin session required.

### `POST /api/admin/dpdp/rights-requests/:id/fulfil`

During the 7 days it answers `409`. Ask the admin to confirm, then send
`{ "isWaitingPeriodSkipped": true }`.

```json
{
  "error": "This person can still cancel until 2027-01-07T09:59:01.292Z. Confirm to delete now.",
  "code": "ERASURE_WAITING_PERIOD",
  "details": {"cancellableUntil": "2027-01-07T09:59:01.292Z"}
}
```

### `POST /api/admin/dpdp/rights-requests/fulfil-all` → 200

Leaves out everyone who can still cancel, and counts them in `waitingCount`:

```json
{"total": 0, "successCount": 0, "waitingCount": 1, "succeeded": [], "failed": []}
```

# Not called by the UI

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
      "id": "6b36275badfb3aa1483808da",
      "title": "Software Architect-(Onsite) Overland Park, KS",
      "company": "Netsmart Technologies, Inc.",
      "location": "Overland Park, KS",
      "countryCodes": ["US"],
      "workMode": "on-site",
      "type": "job",
      "isEntryLevel": false,
      "offersVisa": null,
      "whoCanApply": ["US"],
      "closesOn": null,
      "postedOn": "2026-12-01",
      "url": "https://jobmesh.in/jobs/6b36275badfb3aa1483808da"
    }
  ],
  "page": 1,
  "hasMore": true
}
```

`search_jobs` also takes `city`, `workMode`, `type`, `isEntryLevelOnly`, `isVisaSponsoredOnly`,
`canApplyFrom` and `page`. In every answer null means the job does not say.

`get_job` adds the job's own words and the addresses the company published (`{ email, sourceUrl }`):

```json
{
  "id": "6b36270badfb3aa14837ef80",
  "title": "Analystics Engineer",
  "isOpen": true,
  "company": "Mellow Sleep",
  "location": "India",
  "countryCodes": ["IN"],
  "workMode": "remote",
  "type": "job",
  "isEntryLevel": null,
  "offersVisa": null,
  "whoCanApply": ["IN"],
  "closesOn": null,
  "isRemote": true,
  "visaQuote": null,
  "whoCanApplyQuote": "India",
  "entryLevelQuote": null,
  "hiringEmails": [],
  "skills": ["BigQuery", "dbt", "GCP"],
  "minimumExperienceYears": null,
  "education": null,
  "description": "A B O U T M E L L O W S L E E P Mellow Sleep is a direct-to-consumer sleep brand selling pillows, comforters,…",
  "isDescriptionShortened": false,
  "url": "https://jobmesh.in/jobs/6b36270badfb3aa14837ef80"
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
