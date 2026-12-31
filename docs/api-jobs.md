# Jobs API

> Replaced by [api-all.md](api-all.md), which has the current fields. Kept for its history.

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
      "companyKey": "ramp",
      "places": [{ "countryCode": "GB", "city": "London", "latitude": 51.5085, "longitude": -0.1257 }],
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
| `places` | every place, with the city's coordinates; main one also in `countryCode` and `city`. A null country means the city name exists in several countries ("Cambridge") | `locationQuote` |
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
      { "countryCode": "US", "name": "United States", "latitude": 37.3327, "longitude": -93.7851, "openJobs": 250, "entryLevelJobs": 19 },
      { "countryCode": "CA", "name": "Canada", "latitude": 46.3946, "longitude": -87.6627, "openJobs": 66, "entryLevelJobs": 1 }
    ]
  }
}
```

**2. Cities:** `GET /api/public/explore/map?country=IN`. `jobsWithoutCity` counts jobs that name
the country and no city, such as "Remote, India".

```json
{
  "data": {
    "country": { "countryCode": "IN", "name": "India", "latitude": 21.1008, "longitude": 78.3993 },
    "cities": [
      { "city": "Bengaluru", "latitude": 12.9719, "longitude": 77.5937, "openJobs": 34, "entryLevelJobs": 1 },
      { "city": "Chennai", "latitude": 13.0878, "longitude": 80.2785, "openJobs": 1, "entryLevelJobs": 0 }
    ],
    "jobsWithoutCity": 2
  }
}
```

**3. Companies:** `GET /api/public/explore/map?country=IN&city=Bengaluru`, at most 200, the most
jobs first. Other spellings work too ("Bangalore"). The jobs themselves are
`GET /api/seeker/jobs?country=IN&city=Bengaluru`.

```json
{
  "data": {
    "country": { "countryCode": "IN", "name": "India", "latitude": 21.1008, "longitude": 78.3993 },
    "city": "Bengaluru",
    "companyCount": 3,
    "companies": [
      { "companyKey": "meesho", "companyName": "Meesho", "openJobs": 22, "entryLevelJobs": 0 },
      { "companyKey": "gitlab", "companyName": "Gitlab", "openJobs": 11, "entryLevelJobs": 0 }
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
        "typicalMinimum": 189150,
        "typicalMaximum": 305000,
        "median": 253750,
        "lowerQuarter": 210000,
        "upperQuarter": 283500,
        "sampleSize": 30,
        "companyCount": 5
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
