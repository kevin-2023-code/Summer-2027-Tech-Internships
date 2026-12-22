// Every listed role as one table: listings.csv.
//
// The READMEs are for reading and listings.json is for programs. This one is
// for everybody in between: GitHub shows a CSV as a table with a search box
// over it, and a spreadsheet opens it. It holds the rows the READMEs print,
// with the same words in the same columns.

import { flagsOf, safeUrl, tidyTitle } from './format.mjs';
import { payLabel } from './pay.mjs';
import { namedCountries, placesOf } from './places.mjs';
import { SECTIONS, sectionOf } from './sections.mjs';
import { termLabel } from './terms.mjs';

const WORK_MODES = { onsite: 'On-site', hybrid: 'Hybrid', remote: 'Remote' };
const SECTION_TITLES = new Map(SECTIONS.map((section) => [section.id, section.title]));

/** The columns, each with what it says about a row. */
const COLUMNS = {
  company: (job) => job.companyLabel || job.company,
  role: (job) => tidyTitle(job.title),
  category: (job) => SECTION_TITLES.get(sectionOf(job)),
  location: (job) => placesOf(job).join('; '),
  country: (job) => namedCountries(job).join('; '),
  work_mode: (job) => WORK_MODES[job.remote],
  term: (job) => termLabel(job.title),
  pay: payLabel,
  marks: (job) => flagsOf(job).map((flag) => flag.words).join('; '),
  posted: (job) => (job.updatedAt ?? '').slice(0, 10),
  apply: (job) => safeUrl(job.applyUrl),
  trueinterview: (job) => safeUrl(job.url),
};

/**
 * One field. Quoted when it has to be, and with an apostrophe before anything a
 * spreadsheet would run as a formula: these are other people's titles.
 */
function field(value) {
  const text = String(value ?? '').replace(/\s+/g, ' ').trim();
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return /[",]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/** The whole file, in the order given. `term` keeps the column a list of internships has a use for. */
export function renderCsv(jobs, { term = false } = {}) {
  const columns = Object.entries(COLUMNS).filter(([name]) => term || name !== 'term');
  const lines = jobs.map((job) => columns.map(([, read]) => field(read(job))).join(','));
  return `${[columns.map(([name]) => name).join(','), ...lines].join('\n')}\n`;
}
