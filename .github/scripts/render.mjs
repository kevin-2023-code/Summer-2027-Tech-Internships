#!/usr/bin/env node
// Step 2 of the hourly run: listings.json in, the README files and listings.csv out.
//
// Reads no network and no clock of its own beyond `Date.now()` at the top, so
// it can be run against the committed data file while working on the layout:
//
//   node .github/scripts/render.mjs
//
// It rewrites only what is between the LISTINGS markers of the READMEs. Ages and
// "new today" are counted in calendar days, so when no role has moved a page
// changes once a day and not once an hour. Those files and listings.csv are the
// only things it writes: there is no generated directory, so there is nothing
// for it to prune and nothing it can delete.
//
// Which rows are printed (the whole policy, in order):
//
//   1. a direct link to the employer's own application page — a row whose
//      link goes to LinkedIn, Indeed or another board is left out;
//   2. a field the list has a section for (`sections.mjs`);
//   3. with `entryLevelOnly` in config.json, an entry-level job (`levels.mjs`);
//   4. with an off-season file, a term that is not over yet (`terms.mjs`);
//   5. no older than `maxAgeDaysByHost` allows for its hiring system;
//   6. one row per opening (`dedupeByRow`);
//   7. the file it belongs to — a winter, spring or fall term in the off-season
//      file, the United States and Canada in README.md, everywhere else in
//      README-Global.md;
//   8. the age window — `maxAgeDays`, narrowed by `fitWindow` until the file
//      fits GitHub's rendering limit. Narrowed by AGE, never sampled.
//
// listings.csv holds the roles those files print, each once.
//
// listings.json itself is not filtered: it carries every row the API returned,
// with an apply link where there is one to the employer.

import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { displayNames } from './lib/companies.mjs';
import { renderCsv } from './lib/csv.mjs';
import { isEntryLevel } from './lib/levels.mjs';
import { README_MAX_BYTES, fitWindow, renderListings, replaceBlock } from './lib/markdown.mjs';
import { sectionOf } from './lib/sections.mjs';
import { BIG_TECH, inSizeCut, segmentOf } from './lib/segments.mjs';
import {
  anchorOf,
  countryUnknown,
  dedupeByRow,
  hasDirectApplyLink,
  sortForDisplay,
  splitByRegion,
  withinDays,
  withinHostLimit,
} from './lib/select.mjs';
import { isOffSeason, isOver } from './lib/terms.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');

const count = (n) => n.toLocaleString('en-US');

/**
 * The file's own "back to top" anchor, read off its H1 rather than configured.
 *
 * The files have different titles, so one configured anchor would be wrong in
 * all but one of them — and a "Back to top" link that silently does nothing is
 * the kind of defect nobody reports. Deriving it means renaming a title fixes
 * every link under it on the next run.
 */
function backToTopOf(markdown, path) {
  const heading = /^#\s+(.+)$/m.exec(markdown);
  if (!heading) throw new Error(`${path} has no H1 for the section links to point back at.`);
  return anchorOf(heading[1].trim());
}

/**
 * One README as it WOULD be, without writing it: the widest window that fits,
 * and the file at that window.
 */
async function planReadme({ name, jobs, now, maxDays, block }) {
  const path = join(ROOT, name);
  const existing = await readFile(path, 'utf8');
  const backToTop = backToTopOf(existing, name);
  const at = (days) => replaceBlock(existing, block({ jobs, days, backToTop }));
  const days = fitWindow({ maxDays, maxBytes: README_MAX_BYTES, render: at });
  const next = at(days);
  return {
    name,
    path,
    days,
    next,
    rows: jobs.filter((job) => withinDays(job, days, now)),
    bytes: Buffer.byteLength(next, 'utf8'),
    changed: next !== existing,
  };
}

/**
 * The rows this list prints, each with the name and the mark that are facts
 * about its employer rather than its posting, and how many each rule left out.
 */
function listedRows(listings, config, now) {
  const names = displayNames(listings.map((job) => job.company ?? ''));
  let rows = listings.map((job) => {
    const companyLabel = names.get(job.company ?? '');
    return { ...job, companyLabel, bigTech: [job.company, companyLabel].some((name) => inSizeCut(segmentOf(name), BIG_TECH)) };
  });
  const leftOut = [];
  const keep = (reason, rule) => {
    const kept = rule(rows);
    leftOut.push(`${count(rows.length - kept.length)} ${reason}`);
    rows = kept;
  };
  keep('without a direct employer link', (all) => all.filter(hasDirectApplyLink));
  keep('in no section', (all) => all.filter((job) => sectionOf(job) !== null));
  if (config.entryLevelOnly) keep('not entry level', (all) => all.filter(isEntryLevel));
  if (config.files.offSeason) keep('for a term that is over', (all) => all.filter((job) => !isOver(job.title, now)));
  keep('past the limit of its hiring system', (all) => all.filter((job) => withinHostLimit(job, config.maxAgeDaysByHost, now)));
  keep('the same as a newer row', dedupeByRow);
  return { rows, leftOut };
}

async function main() {
  const config = JSON.parse(await readFile(join(HERE, 'config.json'), 'utf8'));
  const data = JSON.parse(await readFile(join(HERE, 'listings.json'), 'utf8'));
  // The scaffold committed with a fresh repository, before anything has read
  // the catalog. Rendering it would publish "nothing matched" — a statement
  // about the job market — over a file that has simply never been filled.
  if (!data.listingsChangedAt && !data.fetchedAt) {
    throw new Error('listings.json has never been filled. Run `node .github/scripts/fetch.mjs` first.');
  }
  const now = Date.now();
  // The window can be no wider than what was fetched: asking for 120 days of a
  // 60-day read would print "the last 120 days" over 60 days of roles.
  const fetched = config.query.postedWithinDays || Infinity;
  const maxDays = Math.min(config.maxAgeDays ?? fetched, fetched);
  if (!Number.isInteger(maxDays) || maxDays < 1) {
    throw new Error('config.json needs a whole number of days in `maxAgeDays` (or a bounded `query.postedWithinDays`).');
  }

  const listings = data.listings ?? [];
  const { rows, leftOut } = listedRows(listings, config, now);
  const { files, homeLabel } = config;
  const offSeason = files.offSeason ? rows.filter((job) => isOffSeason(job.title)) : [];
  const { home, elsewhere } = splitByRegion(files.offSeason ? rows.filter((job) => !isOffSeason(job.title)) : rows, config.homeCountries);

  const shared = { now, noun: config.noun, product: config.product ?? '', campaign: config.utmCampaign };
  const plan = (name, jobs, page) =>
    planReadme({ name, jobs, now, maxDays, block: (at) => renderListings({ ...shared, ...page, ...at, pointers: [...page.pointers, ...(config.pointers ?? [])] }) });
  const toHome = `🏠 For ${config.noun} in ${homeLabel}, see the [main list](./${files.home})`;

  // The home file last: it prints how many roles the others hold.
  const globalPlan = await plan(files.global, elsewhere, {
    scopeNote: `Roles outside ${homeLabel}, and roles whose country the catalog could not read.`,
    pointers: [toHome],
  });
  const toGlobal = `🌍 For roles outside ${homeLabel}, see [${files.global}](./${files.global}) (${count(globalPlan.rows.length)})`;
  const offSeasonPlan = files.offSeason
    ? await plan(files.offSeason, offSeason, {
        noun: `off-season ${config.noun}`,
        scopeNote: 'Roles in every country whose title names a winter, spring or fall term.',
        pointers: [toHome, toGlobal],
        term: true,
      })
    : null;
  const homePlan = await plan(files.home, home, {
    scopeNote: `Roles in ${homeLabel}.`,
    pointers: [
      ...(offSeasonPlan
        ? [`🍂 For winter, spring and fall terms, see [${files.offSeason}](./${files.offSeason}) (${count(offSeasonPlan.rows.length)})`]
        : []),
      toGlobal,
    ],
  });
  const plans = [homePlan, globalPlan, ...(offSeasonPlan ? [offSeasonPlan] : [])];

  // Each role the pages print, once: one open in two regions is on two of them.
  const onAPage = new Set(plans.flatMap((page) => page.rows));
  const csvPath = join(ROOT, files.csv);
  const csvAt = (days) =>
    renderCsv(sortForDisplay(rows.filter((job) => onAPage.has(job) && withinDays(job, days, now))), { term: Boolean(files.offSeason) });
  const csv = csvAt(fitWindow({ maxDays, maxBytes: README_MAX_BYTES, render: csvAt }));
  const csvChanged = csv !== (await readFile(csvPath, 'utf8').catch(() => ''));

  // What was left out, and why — the numbers a reader of the run log needs to
  // tell a policy from a bug.
  console.log(`${count(listings.length)} listings read. Left out: ${leftOut.join(', ')}.`);
  for (const [page, population] of [
    [homePlan, home],
    [globalPlan, elsewhere],
    [offSeasonPlan, offSeason],
  ]) {
    if (!page) continue;
    const unknown = page === globalPlan ? ` (${count(population.filter(countryUnknown).length)} with no country stated)` : '';
    console.log(
      `  ${page.name}: ${count(page.rows.length)} rows, ${count(page.bytes)} bytes, last ${page.days} of ${maxDays} days — ` +
        `${count(population.length)} eligible${unknown}, ${count(population.length - page.rows.length)} older than the window. ` +
        (page.changed ? 'Rewritten.' : 'Unchanged.'),
    );
  }
  console.log(
    `  ${files.csv}: ${count(csv.split('\n').length - 2)} rows, ${count(Buffer.byteLength(csv, 'utf8'))} bytes. ${csvChanged ? 'Rewritten.' : 'Unchanged.'}`,
  );

  // Every plan was made before anything is written, so a failure above leaves
  // every file exactly as it was — a half-published run is the one state that
  // cannot be recovered from by running it again.
  const written = [];
  for (const page of plans) {
    if (!page.changed) continue;
    await writeFile(page.path, page.next, 'utf8');
    written.push(page.name);
  }
  if (csvChanged) {
    await writeFile(csvPath, csv, 'utf8');
    written.push(files.csv);
  }
  console.log(written.length ? `Updated: ${written.join(', ')}` : 'Everything was already current.');
}

main().catch((err) => {
  console.error(`render failed: ${err.message}`);
  process.exitCode = 1;
});
