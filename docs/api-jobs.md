# Jobs API

For whoever builds the UI. Every example is a real answer from a small test scrape of
30 December 2026 (5 companies per source), shortened where marked with `…`.

Wherever cities or the map are shown, add this credit: **City data © GeoNames, CC BY 4.0**
(link to https://www.geonames.org).

## GET /api/seeker/jobs

The job feed. Public. Filters run in the database across all open jobs.

| Parameter | Values | Meaning |
|---|---|---|
| `page`, `limit` | numbers, limit at most 50 | |
| `sort` | `newest` (default), `entry-level`, `relevance` | `entry-level`: yes first, then unknown, then no; newest first inside each. `relevance` is the default when `search` is used |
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
      "_id": "6b3538cfadfb3aa148377159",
      "JobTitle": "Organic Growth Lead, International",
      "Company": "Ramp",
      "Location": "London, UK",
      "ApplicationURL": "https://jobs.ashbyhq.com/ramp/085e48b9-793b-4d35-840f-bd3f36640648",
      "DirectApplyURL": "https://jobs.ashbyhq.com/ramp/085e48b9-793b-4d35-840f-bd3f36640648/application",
      "PostedDate": "2026-12-19T06:52:51.685Z",
      "listedAt": "2026-12-19T06:52:51.685Z",
      "places": [{ "countryCode": "GB", "city": "London" }],
      "countryCode": "GB",
      "city": "London",
      "locationQuote": "London, UK",
      "workMode": "on-site",
      "workModeQuote": "Workplace: on-site",
      "applyScope": "unknown",
      "applyCountryCodes": [],
      "applyQuote": null,
      "visaSponsorship": "unknown",
      "visaSponsorshipQuote": null,
      "entryLevel": "no",
      "entryLevelQuote": "Organic Growth Lead, International",
      "opportunityType": "job",
      "payCurrency": "GBP",
      "payPeriod": "year",
      "payMinimum": 92000,
      "payMaximum": 126000,
      "payYearlyMinimum": 92000,
      "payYearlyMaximum": 126000,
      "payQuote": "Pay: GBP 92000-126000 per year",
      "Department": "Marketing",
      "ContractType": "Full-time",
      "DescriptionPlain": "ABOUT RAMP Ramp is building the smart infrastructure for finance teams, embedded…",
      "autoTags": { "techStack": [], "roleCategory": "Other", "…": "…" }
    }
  ],
  "totalJobs": 27,
  "totalPages": 27,
  "currentPage": 1,
  "companies": ["Ashby", "Cloudflare", "Cohere", "…"]
}
```

### The facts on a job

Rules read them from the posting. Nothing is guessed: when the posting does not say, the
value is `unknown` (or null) and the quote is null. Show the quote next to the answer.

| Field | Values | Quote |
|---|---|---|
| `places` | every place, main one also in `countryCode` and `city`. A null country means the city name exists in several countries ("Cambridge") | `locationQuote` |
| `workMode` | `remote`, `hybrid`, `on-site`, `unknown` | `workModeQuote` |
| `applyScope` | `countries` (see `applyCountryCodes`), `worldwide`, `unknown` | `applyQuote` |
| `visaSponsorship` | `yes`, `no`, `unknown` | `visaSponsorshipQuote` |
| `entryLevel` | `yes`, `no`, `unknown`. Two or more required years is a no | `entryLevelQuote` |
| `opportunityType` | `job`, `internship`, `apprenticeship`, `research` | |
| `pay…` | as stated (`payMinimum`, `payMaximum`, `payPeriod`) and per year (`payYearly…`) | `payQuote` |

An office job in Pune has `applyScope: "unknown"`, not "India only": the posting may accept
people who would move there.

`GET /api/seeker/jobs/:id` returns the same fields plus the full description.

## GET /api/seeker/jobs/facets

The choices for the filters, with how many open jobs each has. A count is always the number
of jobs its filter returns. Cached for 30 minutes.

```json
{
  "techStack": [{"tag": "Python", "count": 482}, {"tag": "Databricks", "count": 407}, "…"],
  "cities": [{"city": "San Francisco", "countryCode": "US", "count": 336}, {"city": "New York", "countryCode": "US", "count": 317}, "…"],
  "countries": [{"countryCode": "US", "name": "United States", "count": 920}, {"countryCode": "GB", "name": "United Kingdom", "count": 260}, "…"],
  "workModes": [{"value": "unknown", "count": 821}, {"value": "hybrid", "count": 468}, {"value": "remote", "count": 307}, {"value": "on-site", "count": 26}],
  "applyScopes": [{"value": "unknown", "count": 1286}, {"value": "countries", "count": 335}, {"value": "worldwide", "count": 1}],
  "visaSponsorship": [{"value": "unknown", "count": 1614}, {"value": "no", "count": 6}, {"value": "yes", "count": 2}],
  "entryLevels": [{"value": "no", "count": 1184}, {"value": "unknown", "count": 318}, {"value": "yes", "count": 120}],
  "opportunityTypes": [{"value": "job", "count": 1574}, {"value": "internship", "count": 46}, {"value": "research", "count": 2}]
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
