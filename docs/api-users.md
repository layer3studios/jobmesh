# Users API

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
| `criteria.opportunityType` | `job`, `internship`, and other types as the jobs half adds them |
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
  "jobAlerts": [], "alertAndReminderEmails": [], "itemsAlreadyEmailed": []
}
```

The emailed export (`/api/public/dpdp/export`) now carries the same object as `seekerAccount`, or `null` when the address has no seeker account.

## Webhooks (called by providers, not by the UI)

- `POST /api/public/webhooks/ses`: Amazon SNS messages about SES bounces and complaints. `200` when handled, `403` when the signature or topic is wrong, `503` when `AWS_SES_SNS_TOPIC_ARN` is not set.
- `POST /api/public/webhooks/resend`: unchanged address. Permanent bounces and complaints now also stop further email to that address.
