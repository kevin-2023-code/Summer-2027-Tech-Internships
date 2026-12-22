// Turning one API row into the cells a reader sees.
//
// Everything here is pure and clock-free — `now` is an argument — so the same
// listings always render the same table, which is what makes an hourly commit
// a diff of what CHANGED rather than a diff of when it ran.
//
// The input is a scrape of other people's job postings. Every string in it was
// written by someone outside this project, so nothing below prints one without
// escaping it, and nothing turns one into a link without first checking the
// scheme. A `javascript:` "apply" URL in a README is a supply-chain bug with a
// hyperlink on it.

import { placesOf, remoteLabel } from './places.mjs';

/**
 * Text bound for a cell of a Markdown table, printed exactly as it reads.
 *
 * A title is one line of somebody else's text, and in a table every character
 * Markdown knows is a way for it to stop being one: a `|` ends the cell, a line
 * break ends the table, `<` opens a tag, `*` and `_` eat themselves. GitHub also
 * links a bare address and turns `:name:` into a picture, neither of which a
 * backslash stops; a zero-width space does.
 */
export function cellText(value) {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/[\\`*_~|[\]$]/g, '\\$&')
    .replace(/https?:\/\/|www\.|:(?=[\w+-]+:)|(?<=[\w.+-])@(?=[\w-]+\.)/gi, '$&\u200b');
}

/** A role title without the comma or dash an export left at its end. */
export function tidyTitle(value) {
  return String(value ?? '').replace(/[\s,;:|–—-]+$/u, '').trim();
}

/**
 * The URL, if it is one a link may point at, else null.
 *
 * http(s) only, and parsed rather than pattern-matched: `javascript:` survives
 * a surprising number of hand-written checks (tabs, newlines and comments are
 * all legal inside a scheme) and none of them survive `new URL`.
 */
export function safeUrl(value) {
  if (typeof value !== 'string' || value === '') return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null;
  } catch {
    return null;
  }
}

/**
 * A page on trueinterview.io tagged as a visit from this repository, so an
 * arrival here can be told from one that came from a search engine. Existing
 * query parameters and any fragment are kept; a URL that is not on the site,
 * or a missing campaign, comes back untouched.
 */
export function siteUrl(value, campaign) {
  if (!campaign || typeof value !== 'string') return value;
  let url;
  try {
    url = new URL(value);
  } catch {
    return value;
  }
  if (url.hostname !== 'trueinterview.io') return value;
  url.searchParams.set('utm_source', 'github');
  url.searchParams.set('utm_medium', 'repo');
  url.searchParams.set('utm_campaign', campaign);
  return url.toString();
}

const DAY_MS = 86_400_000;

/**
 * How many calendar days ago `iso` was, or null when there is no usable date.
 *
 * Calendar days in UTC, because that is what the tables are sorted by. Counted
 * in hours, two roles posted on one day read `1d` and `0d` side by side, and
 * the Age column looks unsorted.
 */
export function ageInDays(iso, now) {
  if (typeof iso !== 'string' || iso === '') return null;
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return null;
  return Math.max(0, Math.floor(now / DAY_MS) - Math.floor(at / DAY_MS));
}

/**
 * The Age cell: `0d` … `29d`, then months.
 *
 * A listing with no date reads `—` rather than `0d`. "We don't know when this
 * was posted" and "this was posted today" are opposite facts about whether it
 * is worth opening, and the second one is the one that wastes an application.
 */
export function ageLabel(days) {
  if (days === null) return '—';
  if (days < 30) return `${days}d`;
  return `${Math.max(1, Math.floor(days / 30))}mo`;
}

/** How many places a Location cell prints before it folds them away. */
export const LOCATIONS_INLINE = 3;

/** The most places one fold lists. A posting open in two hundred offices is
 *  rare, and it must not be the row that takes the page over its budget. */
const LOCATIONS_FOLDED_MAX = 25;

/**
 * The Location cell.
 *
 * Up to three places are printed one per line; four or more collapse into a
 * `<details>` with the count as its summary, so a role open in forty offices
 * costs the table one line until a reader asks for the rest — and the places
 * are still in the page for Ctrl+F.
 *
 * A remote role says the countries it is remote in, because "Remote" alone
 * answers the wrong question for anyone outside that country.
 */
export function locationLabel(job) {
  if (job.remote === 'remote') return cellText(remoteLabel(job, LOCATIONS_INLINE));
  const places = placesOf(job).map(cellText);
  if (!places.length) return '—';

  const hybrid = job.remote === 'hybrid' && !places.some((place) => /hybrid/i.test(place)) ? ' (hybrid)' : '';
  if (places.length <= LOCATIONS_INLINE) return places.join('<br>') + hybrid;

  const listed = places.slice(0, LOCATIONS_FOLDED_MAX);
  const hidden = places.length - listed.length;
  return (
    `<details><summary><strong>${places.length} locations</strong>${hybrid}</summary>` +
    listed.join('<br>') +
    (hidden > 0 ? `<br>+${hidden} more` : '') +
    '</details>'
  );
}

/**
 * The marks a row can carry, in the order the legend and the cell print them.
 *
 * Each one is something the row can actually evidence:
 *
 *   * `🔥` — the employer is in the hand-written registry as a technology
 *     company with 10,000+ people. The caller resolves that and passes it in as
 *     `job.bigTech`; a company the registry has never heard of is not marked.
 *     It is about the employer, so it stands before the company's name.
 *   * the visa, citizenship and clearance marks — the API's `eligibility`,
 *     which holds what the posting says in so many words and nothing else.
 *     `citizen_only` covers a "U.S. person" rule as well, which a permanent
 *     resident meets, and it is read from postings in every country, so the
 *     flag stands only on a role that is in the United States.
 *   * `🎓` — the TITLE asks for a Master's or a PhD. It is read from the title
 *     and nowhere else, and a title that also names a bachelor's is left alone:
 *     "BS/MS" is an invitation, not a requirement.
 *
 * A mark no printed row carries is in no legend. There is none for a closed
 * role: the API returns only live postings.
 */
export const FLAGS = [
  { id: 'bigTech', emoji: '🔥', words: 'Big Tech', legend: 'Big Tech — a technology company with 10,000+ employees' },
  { id: 'noSponsorship', emoji: '🛂', words: 'No visa sponsorship', legend: 'Does not offer visa sponsorship' },
  {
    id: 'usCitizens',
    emoji: '🇺🇸',
    words: 'U.S. citizens only (some accept permanent residents)',
    legend: 'Requires U.S. citizenship — some of these also accept permanent residents, so check the posting',
  },
  {
    id: 'citizens',
    emoji: '🪪',
    words: 'Citizens only (some accept permanent residents)',
    legend: 'Open only to citizens of the country, and at some employers its permanent residents',
  },
  { id: 'clearance', emoji: '🛡️', words: 'Security clearance', legend: 'Requires a security clearance, or being able to get one' },
  { id: 'sponsorsVisa', emoji: '✅', words: 'Sponsors visas', legend: 'Offers visa sponsorship' },
  { id: 'advancedDegree', emoji: '🎓', words: 'Advanced degree', legend: "The title asks for an advanced degree (Master's or PhD)" },
];

const ADVANCED_DEGREE = /\b(?:ph\.?\s?d|doctoral|doctorate|post-?doc(?:toral)?|master['’]?s)\b/i;
const BACHELORS = /\b(?:bachelor['’]?s?|undergrad(?:uate)?s?|b\.?s\.?|b\.?a\.?)\b/i;

/** True when the title itself asks for a Master's or a PhD, and for nothing less. */
export function asksAdvancedDegree(title) {
  const text = String(title ?? '');
  return ADVANCED_DEGREE.test(text) && !BACHELORS.test(text);
}

/** The marks this row carries, as {@link FLAGS} entries, in their order. */
export function flagsOf(job) {
  const says = new Set(Array.isArray(job.eligibility) ? job.eligibility : []);
  const inUs = (job.countries ?? []).includes('United States');
  const carries = {
    bigTech: Boolean(job.bigTech),
    noSponsorship: says.has('no_sponsorship'),
    usCitizens: says.has('citizen_only') && inUs,
    citizens: says.has('citizen_only') && !inUs,
    clearance: says.has('clearance_required'),
    sponsorsVisa: says.has('sponsors_visa'),
    advancedDegree: asksAdvancedDegree(job.title),
  };
  return FLAGS.filter((flag) => carries[flag.id]);
}

/** The marks the Role cell prints after the title: every one but the employer's own. */
export function markers(job) {
  return flagsOf(job)
    .filter((flag) => flag.id !== 'bigTech')
    .map((flag) => flag.emoji)
    .join(' ');
}
