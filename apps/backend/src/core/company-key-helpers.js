// FILE: src/core/company-key-helpers.js
// One spelling per company, so its jobs, YC entry, funding and hiring addresses meet:
// "FurtherAI", "Further AI" and "further-ai" are all "furtherai".

export const toCompanyKey = (name) => String(name ?? '')
  .normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g, '');
