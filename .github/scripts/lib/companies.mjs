// One employer, one name, one key.
//
// The catalog stores a company as whatever string the posting carried, and the
// same employer reaches it several ways: `SpaceX` from one board and `Spacex`
// from another, `OpenAI` and `Openai`, `CoreWeave` and `Coreweave`. Seventeen
// employers in today's snapshot are spelled two ways, which is enough to make a
// generated list look ungenerated — the same company shown twice, a dozen rows
// apart, under two spellings.
//
// So every surface that names a company goes through `companyLabel`, and every
// surface that FILES one goes through `companyKey`. The key is what the company
// registry is keyed on, which is the whole reason this exists: a segment
// registry keyed on raw strings would classify `SpaceX` and leave `Spacex` in
// the unclassified pile.
//
// The rules are a transcription of the site's own `formatCompany` /
// `companySlug` (`web/lib/labels.ts` in the app repository), and they are a
// transcription rather than an import because this repository has no build step
// and must render from a committed JSON file with nothing installed. The same
// transcription lives in the question-bank repository's `scripts/labels.py`,
// which is what lets a company page there and a job row here agree on the
// employer's name.

/**
 * Tokens that stay uppercase when title-casing a name we have no label for.
 */
const ACRONYMS = new Set([
  'ai', 'ml', 'ui', 'ux', 'ios', 'qa', 'sre', 'api', 'sde', 'swe', 'llm',
  'nlp', 'hr', 'it', 'pm', 'tpm', 'em', 'hp', 'ibm', 'kla', 'amd', 'nxp',
  'gm', 'ge', 'bmw', 'sap', 'usa', 'uk',
]);

/**
 * Spellings only a human can fix: casing the rules cannot recover, and word
 * breaks that are not in the string.
 *
 * Keyed by the LOWERCASED raw name, and consulted before every other rule —
 * which is the whole point, since `Spacex` already carries a capital and would
 * otherwise be kept exactly as the posting wrote it.
 *
 * Adding an entry is the fix for "this employer appears twice in the list".
 */
export const COMPANY_LABELS = new Map(Object.entries({
  'spacex': 'SpaceX',
  'openai': 'OpenAI',
  'xai': 'xAI',
  'x-ai': 'xAI',
  'deepmind': 'DeepMind',
  'abbvie': 'AbbVie',
  'applovin': 'AppLovin',
  'circleci': 'CircleCI',
  'clickup': 'ClickUp',
  'coreweave': 'CoreWeave',
  'pagerduty': 'PagerDuty',
  'sonarsource': 'SonarSource',
  'gitlab': 'GitLab',
  'github': 'GitHub',
  'paypal': 'PayPal',
  'youtube': 'YouTube',
  'doordash': 'DoorDash',
  'bytedance': 'ByteDance',
  'tiktok': 'TikTok',
  'linkedin': 'LinkedIn',
  'nvidia': 'NVIDIA',
  'ibm': 'IBM',
  'aws': 'AWS',
  'sap': 'SAP',
  'sofi': 'SoFi',
  'capitalone': 'Capital One',
  'goldmansachs': 'Goldman Sachs',
  'jpmorgan': 'JPMorgan',
  'twosigma': 'Two Sigma',
  'akunacapital': 'Akuna Capital',
  'walmartlabs': 'Walmart Labs',
  'scaleai': 'Scale AI',
  'scale.ai': 'Scale AI',
  'elevenlabs': 'ElevenLabs',
  'mistral ai': 'Mistral AI',
  'mistral-ai': 'Mistral AI',
  'nuro': 'Nuro',
  'margo': 'Margo',
  'awin': 'Awin',
  'chaos industries': 'CHAOS Industries',
  'fieldai': 'Field AI',
  'e space': 'E-Space',
  'crowdstrike': 'CrowdStrike',
  'servicenow': 'ServiceNow',
  'mongodb': 'MongoDB',
  'hashicorp': 'HashiCorp',
  'digitalocean': 'DigitalOcean',
  'squarespace': 'Squarespace',
  'thoughtworks': 'Thoughtworks',
  'epam': 'EPAM',
  'pwc': 'PwC',
  'ey': 'EY',
  'kpmg': 'KPMG',
  'tcs': 'TCS',
  'wsp': 'WSP',
  'hpe': 'HPE',
  'amd': 'AMD',
  'kla': 'KLA',
  'nxp semiconductors': 'NXP Semiconductors',
  // One employer reaching the catalog under a legal name and a trading name.
  // Only where the two are plainly the same company: an entry here MERGES two
  // rows of the list into one, so it is the alias table's one irreversible
  // edit and is not the place to be clever about suffixes in general.
  'chicagotrading': 'Chicago Trading',
  'verkada inc.': 'Verkada',
  'verkada inc': 'Verkada',
  'valon mortgage': 'Valon',
  'amazon.com': 'Amazon',
  'globalizationpartners': 'G-P',
  'jpmorganchase': 'JPMorgan',
  're build': 'Re:Build Manufacturing',
  're:build manufacturing': 'Re:Build Manufacturing',
  'samsung semiconductor inc (us)': 'Samsung Semiconductor',
  'shield': 'Shield AI',
  'wd': 'Western Digital',
  'workstream ai': 'Workstream',
  // Names a posting carries in lower case, as a slug, or misspelled.
  'a.i. solutions': 'a.i. solutions',
  'adjoe': 'adjoe',
  'asm': 'ASM',
  'axelera-ai': 'Axelera AI',
  'calicolabs': 'Calico Labs',
  'fehr-&-peers': 'Fehr & Peers',
  'gdh': 'GHD',
  'hpr': 'HPR',
  'i3': 'i3',
  'icapital': 'iCapital',
  'ifm efector inc.': 'ifm efector',
  'indie': 'indie Semiconductor',
  'ionos de': 'IONOS',
  'national information solutions cooperative (nisc': 'NISC',
  'opusclip': 'OpusClip',
  'pear vc': 'Pear VC',
  'raft-company-website': 'Raft',
  'regent': 'REGENT',
  'sqa-services': 'SQA Services',
  'thyssenkrupp': 'thyssenkrupp',
  'tkda': 'TKDA',
  'nbcuniversal': 'NBCUniversal',
  'woven by toyota': 'Woven by Toyota',
}));

/** The names a human settled, which no rule below re-cases. */
const CURATED = new Set(COMPANY_LABELS.values());

/** Title-cases a slug-shaped name, keeping known acronyms uppercase. */
export function titleize(value) {
  return String(value ?? '')
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((part) => (ACRONYMS.has(part.toLowerCase()) ? part.toUpperCase() : part.slice(0, 1).toUpperCase() + part.slice(1)))
    .join(' ');
}

/**
 * The display name for a company as the catalog stored it.
 *
 * Free text the catalog holds as authored — anything with a space or a capital
 * that the table above does not override — is left exactly as written. That is
 * the site's own rule and the reason "Susquehanna International Group" comes
 * back whole rather than re-cased into something nobody writes.
 */
export function companyLabel(company) {
  const raw = String(company ?? '').trim();
  if (!raw) return '';
  const known = COMPANY_LABELS.get(raw.toLowerCase());
  if (known) return known;
  if (/\p{Lu}/u.test(raw) || raw.includes(' ')) return raw;
  return titleize(raw.toLowerCase());
}

/**
 * The key one employer is filed under — the site's own slug derivation.
 *
 * Derived from the LABEL rather than the raw string, so the alias table above
 * collapses two spellings onto one key for free. `&` becomes ` and ` before the
 * rest is stripped, so `Ci&t`, `CI&T` and `Ci and T` all collapse onto one key
 * — which is the point, they are one employer — and `H&M` becomes `h-and-m`
 * rather than the `h-m` a bare strip would produce.
 */
export function companyKey(company) {
  return companyLabel(company)
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** How a company is registered rather than what it is called. */
const LEGAL_ENDING =
  /(?:,\s*|\s+)(?:inc|incorporated|l\.?l\.?c|ltd|limited|gmbh(?:\s*&\s*co\.?(?:\s*kg)?)?|pte|pty|pvt|private|plc|l\.?l\.?p|sas)\.?$|(?:,\s*|\s+)(?:L\.?P|AG|S\.A|B\.?V|N\.?V)\.?$/i;

/**
 * The name a row prints: {@link companyLabel}, without the paperwork.
 *
 * `Podium Systems Private Limited` is Podium Systems to everyone who works
 * there, and a column of `, Inc.` is width a phone does not have. An ending is
 * never the whole name (`SAS` is a company), and `Corporation` and `Company`
 * stay, because Fox Corporation and The Nuclear Company are what they are
 * called.
 */
export function tradingName(company) {
  // "Hewlett Packard Enterprise | HPE": one employer under two of its names.
  let name = companyLabel(String(company ?? '').split(/\s+\|\s+/)[0]);
  while (LEGAL_ENDING.test(name)) name = name.replace(LEGAL_ENDING, '');
  name = COMPANY_LABELS.get(name.toLowerCase()) ?? name;
  return CURATED.has(name) || name !== name.toLowerCase() ? name : titleize(name);
}

/** What two spellings of one employer share: letters and digits, in any script. */
function employerKey(name) {
  return name
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

/** The spelling to print when a list holds several, best first. */
function bySpelling(a, b) {
  const curated = (name) => (CURATED.has(name) ? 1 : 0);
  const shouts = (name) => (name.length > 5 && name === name.toUpperCase() ? 1 : 0);
  const capitals = (name) => (name.match(/\p{Lu}/gu) ?? []).length;
  return (
    curated(b) - curated(a) ||
    shouts(a) - shouts(b) ||
    b.split(' ').length - a.split(' ').length ||
    capitals(b) - capitals(a) ||
    (a < b ? -1 : 1)
  );
}

/**
 * The name to print for every company of a list, by its raw string.
 *
 * Worked out over the whole list, because "one employer, two spellings" is a
 * fact about two rows: `SharkNinja` and `Sharkninja`, `Lucid Motors` and
 * `Lucidmotors`, `Intel` and `Intel Corporation` each become one name, whether
 * or not anyone has added them to the table above.
 */
export function displayNames(companies) {
  const spellings = new Map();
  const keyOf = new Map();
  for (const raw of new Set(companies)) {
    const name = tradingName(raw);
    const key = employerKey(name) || name;
    keyOf.set(raw, key);
    spellings.set(key, [...(spellings.get(key) ?? []), name]);
  }
  const best = (key) => {
    const short = key.replace(/(?:corporation|corp)$/, '');
    return [...new Set(spellings.get(short !== key && spellings.has(short) ? short : key))].sort(bySpelling)[0];
  };
  return new Map([...keyOf].map(([raw, key]) => [raw, best(key)]));
}
