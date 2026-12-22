// Rows in, Markdown out.
//
// The README IS the list: every role inside the window on one page a reader
// can Ctrl+F, in category sections, newest first. There are no filter pages —
// the one thing that bounds the page is GitHub's own rendering limit, and the
// page meets it by narrowing its AGE WINDOW (see `fitWindow`), never by
// sampling.
//
// The tables are Markdown rather than HTML: a row is a third shorter, which is
// what lets the page hold the whole window, and it can be read in a diff.
//
// Pure: nothing here reads a file, a clock or the network. `now` travels in.

import { ageInDays, ageLabel, cellText, FLAGS, flagsOf, locationLabel, markers, safeUrl, siteUrl, tidyTitle } from './format.mjs';
import { payLabel } from './pay.mjs';
import { groupBySection } from './sections.mjs';
import { anchorOf, sortForDisplay, withinDays } from './select.mjs';
import { termLabel } from './terms.mjs';

export const BLOCK_START = '<!-- LISTINGS:START — everything between these markers is generated hourly. Edit the scripts, not the table. -->';
export const BLOCK_END = '<!-- LISTINGS:END -->';

/** GitHub renders at most this many bytes of a Markdown file. */
export const GITHUB_RENDER_LIMIT = 512_000;

/**
 * Where a README has to stay. Under the limit by a margin rather than at it:
 * the Age cells grow a byte as roles pass ten days, and a file that fits by a
 * hundred bytes at noon is truncated by dinner.
 */
export const README_MAX_BYTES = 490_000;

/**
 * The Application button and the TrueInterview icon, relative to the READMEs.
 * Together they are drawn just narrower than the word "Application": a column
 * is as narrow as its content can be broken, and an icon that does not fit
 * beside the button drops under it and makes every row twice as tall.
 */
export const APPLY_BUTTON = 'assets/apply.svg';
export const SITE_ICON = 'assets/ti.svg';

/**
 * The share of a page's rows that must state their pay before the page has a
 * Pay column. Most postings outside the US and Canada state none, and a column
 * that is empty all the way down is width taken from the ones that are not.
 */
const PAY_COLUMN_SHARE = 0.2;

/** The Age cell — the last cell of a row — and the "new today" counts: both are
 *  a function of the clock rather than of the listings. */
const AGE_CELL = /\| (\d+d|\d+mo|—) \|$/gm;
const NEW_TODAY = / · [\d,]+ new today$/gm;

const count = (n) => n.toLocaleString('en-US');

/** Keeps a pay range on one line; the dash in it is otherwise a place to break. */
const WORD_JOINER = '\u2060';

/** A URL as a Markdown link takes it, with nothing in it that could end the link or the cell. */
function linkTarget(url) {
  return url.replace(/[()|\\<>`\s]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`);
}

/**
 * The Application cell: a button straight to the employer's posting, and a
 * small icon to the same role on TrueInterview.
 *
 * Two links with two different jobs. The button is the one a reader came for
 * and it never goes anywhere but the employer; the icon is where the role can
 * be scored against a CV and tracked. A URL that is not http(s) renders as
 * nothing at all rather than as a dead or dangerous link.
 */
function applicationCell(job, campaign) {
  const apply = safeUrl(job.applyUrl);
  const page = siteUrl(safeUrl(job.url), campaign);
  const parts = [];
  if (apply) parts.push(`[![Apply](${APPLY_BUTTON})](${linkTarget(apply)})`);
  if (page) parts.push(`[![TrueInterview](${SITE_ICON})](${linkTarget(page)})`);
  return parts.length ? parts.join(' ') : '—';
}

/** The Company cell. `↳` repeats the company above it. */
function companyCell(job, previousCompany) {
  const name = job.companyLabel || job.company || '';
  if (name && name === previousCompany) return '↳';
  return `${job.bigTech ? '🔥 ' : ''}**${cellText(name) || '—'}**`;
}

function roleCell(job) {
  const mark = markers(job);
  return `${cellText(tidyTitle(job.title)) || 'Untitled role'}${mark ? ` ${mark}` : ''}`;
}

/**
 * One table, in the order given. Empty in means empty out — never a table with
 * only a header.
 *
 *   * `term` — print the Term column (the off-season page).
 *   * `pay`  — print the Pay column.
 */
export function renderTable(jobs, { now, campaign, term = false, pay = false }) {
  if (!jobs.length) return '';
  const line = (cells) => `| ${cells.join(' | ')} |`;
  const heads = ['Company', 'Role', 'Location', ...(term ? ['Term'] : []), ...(pay ? ['Pay'] : []), 'Application', 'Age'];
  const rows = [];
  let previousCompany = null;
  for (const job of jobs) {
    rows.push(
      line([
        companyCell(job, previousCompany),
        roleCell(job),
        locationLabel(job),
        ...(term ? [termLabel(job.title)] : []),
        ...(pay ? [payLabel(job).replace('–', `–${WORD_JOINER}`)] : []),
        applicationCell(job, campaign),
        ageLabel(ageInDays(job.updatedAt, now)),
      ]),
    );
    previousCompany = job.companyLabel || job.company || '';
  }
  return [line(heads), line(heads.map((head) => (head === 'Application' ? ':---:' : '---'))), ...rows].join('\n');
}

/** The legend, holding only the marks at least one printed row carries. */
function renderLegend(jobs) {
  const used = new Set(jobs.flatMap(flagsOf));
  const lines = FLAGS.filter((flag) => used.has(flag)).map((flag) => `- ${flag.emoji} ${flag.legend}`);
  if (jobs.some((job) => job.eligibility?.length)) {
    lines.push('', 'A role without a visa or citizenship mark is one whose posting does not say, or that has not been read for it yet.');
  }
  return lines.length ? ['## Legend', '', ...lines, ''] : [];
}

/**
 * Everything between the markers of one README.
 *
 * `jobs` is the file's whole population, already filtered to the rows this
 * list prints; this function applies the age window and nothing else, so the
 * headline, the index and the sections all count the same rows.
 *
 *   * `days`       — the age window, stated on the page in one line.
 *   * `noun`       — "internships", "new-grad roles".
 *   * `backToTop`  — the anchor of the file's own H1.
 *   * `product`    — the one product line, as Markdown.
 *   * `pointers`   — the "looking for something else" lines, as Markdown.
 *   * `scopeNote`  — which regions this file covers, as a sentence.
 *   * `campaign`   — the utm_campaign that tags links to the site.
 *   * `term`       — print each role's term in a column.
 */
export function renderListings({ jobs, now, days, noun, backToTop, product, pointers = [], scopeNote = '', campaign, term = false }) {
  const shown = jobs.filter((job) => withinDays(job, days, now));
  const buckets = groupBySection(shown).map((bucket) => ({ ...bucket, jobs: sortForDisplay(bucket.jobs) }));
  const printed = buckets.flatMap((bucket) => bucket.jobs);
  const total = printed.length;
  const pay = printed.filter(payLabel).length >= total * PAY_COLUMN_SHARE;
  const windowLine =
    `_${scopeNote ? `${scopeNote} ` : ''}Posted in the last ${days} ${days === 1 ? 'day' : 'days'}, ` +
    `each with a direct link to the employer’s own application page. ${pay ? 'Pay is read from the posting. ' : ''}Refreshed hourly._`;

  const body = [BLOCK_START, ''];

  if (!total) {
    // Reachable only when the catalog returned rows and none of them is inside
    // the window — fetch.mjs refuses an empty read long before this.
    body.push(`_No ${noun} with a direct application link were posted in the last ${days} days._`, '');
    if (pointers.length) body.push('> **Looking for something else?**', '>', ...pointers.map((line) => `> ${line}  `), '');
    body.push(BLOCK_END);
    return body.join('\n');
  }

  body.push(`### Browse ${count(total)} ${noun} by category`, '');
  for (const bucket of buckets) {
    const heading = `${bucket.emoji} ${bucket.title}`;
    const today = bucket.jobs.filter((job) => ageInDays(job.updatedAt, now) === 0).length;
    body.push(
      `${bucket.emoji} **[${bucket.title}](#${anchorOf(heading)})** (${count(bucket.jobs.length)})` +
        (today ? ` · ${count(today)} new today` : ''),
      '',
    );
  }
  body.push('---', '');

  if (product) body.push(product, '');
  body.push(...renderLegend(printed));
  if (pointers.length) body.push('> **Looking for something else?**', '>', ...pointers.map((line) => `> ${line}  `), '');
  body.push(windowLine, '');

  for (const bucket of buckets) {
    body.push(
      `## ${bucket.emoji} ${bucket.title}`,
      '',
      `[Back to top](#${backToTop})`,
      '',
      renderTable(bucket.jobs, { now, campaign, term, pay }),
      '',
    );
  }

  body.push(BLOCK_END);
  return body.join('\n');
}

/**
 * The widest age window, in whole days, whose rendering fits the budget.
 *
 * The page promises every role inside its window, so the only honest way to
 * make it smaller is to make the window shorter — the OLDEST rows go, in
 * order, and the page says which window it ended up with. `render(days)`
 * returns the whole file as it would be written; its size only ever grows with
 * `days`, so a binary search finds the cut.
 *
 * Throws when even one day does not fit. That is a run to fail rather than a
 * file to publish: a truncated list looks broken to everyone who arrives, and
 * an hour-old one does not.
 */
export function fitWindow({ maxDays, maxBytes = README_MAX_BYTES, render }) {
  const sizeAt = (days) => Buffer.byteLength(render(days), 'utf8');
  if (sizeAt(maxDays) <= maxBytes) return maxDays;
  if (sizeAt(1) > maxBytes) {
    throw new Error(
      `one day of roles is ${count(sizeAt(1))} bytes, over the ${count(maxBytes)}-byte budget ` +
        `(GitHub stops rendering a Markdown file at ${count(GITHUB_RENDER_LIMIT)}).`,
    );
  }
  let fits = 1;
  let over = maxDays;
  while (over - fits > 1) {
    const middle = Math.floor((fits + over) / 2);
    if (sizeAt(middle) <= maxBytes) fits = middle;
    else over = middle;
  }
  return fits;
}

/** Replaces the generated block in `existing`, keeping every hand-written line. */
export function replaceBlock(existing, block) {
  const start = existing.indexOf(BLOCK_START);
  const end = existing.indexOf(BLOCK_END);
  if (start === -1 || end === -1 || end < start) {
    throw new Error(
      'The listings markers are missing from the file. Restore BLOCK_START / BLOCK_END or delete the file and let the next run recreate it.',
    );
  }
  return existing.slice(0, start) + block + existing.slice(end + BLOCK_END.length);
}

/** The days an Age cell says, near enough to compare two of them. */
const daysIn = (cell) => (cell.endsWith('mo') ? Number.parseInt(cell, 10) * 30 : Number.parseInt(cell, 10) || 0);

/**
 * Whether two renderings differ in anything worth committing.
 *
 * The Age cells and the "new today" counts are read apart from the rest: they
 * are a function of the clock, not of the catalog. Without that this returns
 * true on almost every hourly run of a large list even when no row has moved —
 * each posting's age ticks over at its own time of day — and a history where
 * most commits are "the clock advanced" cannot be read for what it is for: when
 * this employer posted, when that one pulled the role.
 *
 * But a page nobody rewrites ages in place, so once its ages have fallen two
 * days behind, that alone is a change.
 *
 * What is NOT read apart is anything that changes what the page says: a role
 * arriving, leaving, or ageing out of the window, and the window itself.
 */
export function changedBeyondClock(before, after) {
  const text = [before, after].map((value) => String(value ?? ''));
  const [was, is] = text.map((value) => value.replace(AGE_CELL, '| · |').replace(NEW_TODAY, ''));
  if (was !== is) return true;
  const [then, now] = text.map((value) => [...value.matchAll(AGE_CELL)].map((match) => daysIn(match[1])));
  return then.some((days, index) => Math.abs(days - now[index]) >= 2);
}
