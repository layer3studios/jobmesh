// FILE: src/services/explore/hiring-email-reader.js
// Finds a company's published hiring addresses, such as careers@, in a posting or a page.
//
// An address is kept only when all of these hold:
//   - its name is a hiring role from the list below, so a person's address never passes;
//   - its domain is the company's own, so no agency, free mail or other company;
//   - the words around it are about applying. Most careers@ addresses in postings are
//     for disability accommodations, data requests or fraud reports, not for hiring.
// Nothing is guessed: the address is stored exactly as it was published.

import { toCompanyKey } from '../../core/company-key-helpers.js';
import { toSentences, toQuote } from '../../core/jobFacts/posting-text.js';

const ROLE = 'careers?|jobs?|hr|hiring|recruit|recruiting|recruitment|recruiters?|talent|talentacquisition|internships?|interns|graduates?|apprenticeships?|campus|earlycareers|apply|applications?|resumes?|cvs?|joinus|work|workwithus';
const PLACE_OR_TEAM = 'team|in|india|us|usa|uk|eu|europe|emea|apac|ca|canada|de|sg|au|global|tech|engineering';
const HIRING_ADDRESS = new RegExp(`^(?:${ROLE})(?:[._-]?(?:${PLACE_OR_TEAM}))?$`, 'i');
const ADDRESS = /([a-z0-9._%+-]+)@((?:[a-z0-9-]+\.)+[a-z]{2,24})\b/gi;
const NOT_FOR_HIRING = /accommodat|adjustment|disabilit|accessib|assistance|privacy|personal data|data protection|gdpr|fraud|scam|phishing|impersonat|suspicious|legitima|authentic|verify|report |unsolicited|agenc(?:y|ies)|artificial intelligence|\bAI\b|complain|grievance/i;
const MINIMUM_KEY_LENGTH = 3;

/** The name in "mail.acme.co.uk" is "acme". */
function readDomainKey(domain) {
  const nameParts = domain.toLowerCase().split('.').slice(0, -1);
  const isCountrySuffix = nameParts.length > 1 && /^(?:co|com|org|net|ac|gov)$/.test(nameParts.at(-1));
  return toCompanyKey(nameParts.at(isCountrySuffix ? -2 : -1));
}

/** "Acme Labs" owns acme.com and acmelabs.io. It does not own staffing.com. */
function isOwnDomain(domain, { companyName, websiteHost }) {
  if (websiteHost && (domain === websiteHost || domain.endsWith(`.${websiteHost}`))) return true;
  const domainKey = readDomainKey(domain);
  const companyKey = toCompanyKey(companyName);
  if (Math.min(domainKey.length, companyKey.length) < MINIMUM_KEY_LENGTH) return false;
  return domainKey.startsWith(companyKey) || companyKey.startsWith(domainKey);
}

/** A mailto link may show other words than its address: <a href="mailto:x">Write to us</a>. */
const showMailtoAddresses = (html) => String(html ?? '').replace(/<a\b[^>]*?mailto:([^"'?>\s]+)[^>]*>([\s\S]*?)<\/a>/gi,
  (_link, address, label) => (label.toLowerCase().includes(address.toLowerCase()) ? label : `${label} ${address} `));

/** [{ email, quote }], each address once. */
export function readHiringEmails(html, company) {
  const found = new Map();
  if (!String(html ?? '').includes('@')) return [];
  const sentences = toSentences(showMailtoAddresses(html));
  sentences.forEach((sentence, position) => {
    const context = `${sentences[position - 1] ?? ''} ${sentence}`;
    for (const match of sentence.matchAll(ADDRESS)) {
      const [address, name, domain] = [match[0].toLowerCase(), match[1], match[2].toLowerCase()];
      if (found.has(address) || !HIRING_ADDRESS.test(name) || !isOwnDomain(domain, company) || NOT_FOR_HIRING.test(context)) continue;
      found.set(address, { email: address, quote: toQuote(sentence, match.index) });
    }
  });
  return [...found.values()];
}
