// The generator's tests. `node --test .github/scripts/`
//
// They run in CI before any run is allowed to rewrite the published list,
// because the failures that matter here are all silent: a renderer that drops
// rows still produces a plausible-looking table, an index whose anchors have
// drifted still produces links that simply do nothing, and a page a few bytes
// over GitHub's limit loses its bottom third without an error anywhere.

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { ageInDays, ageLabel, asksAdvancedDegree, cellText, flagsOf, locationLabel, markers, safeUrl, siteUrl, tidyTitle } from './lib/format.mjs';
import {
  AGGREGATOR_HOSTS,
  anchorOf,
  countryUnknown,
  dedupeByApplication,
  dedupeByRow,
  hasDirectApplyLink,
  hostOf,
  sortForDisplay,
  sortJobs,
  splitByRegion,
  withinDays,
  withinHostLimit,
} from './lib/select.mjs';
import {
  APPLY_BUTTON,
  BLOCK_END,
  BLOCK_START,
  GITHUB_RENDER_LIMIT,
  README_MAX_BYTES,
  SITE_ICON,
  fitWindow,
  renderListings,
  renderTable,
  replaceBlock,
} from './lib/markdown.mjs';
import { COMPANY_LABELS, companyKey, companyLabel, displayNames, tradingName } from './lib/companies.mjs';
import { COMPANY_SEGMENTS } from './lib/company-registry.mjs';
import { BIG_TECH, SECTORS, SIZES, coverage, inSizeCut, segmentOf } from './lib/segments.mjs';

const NOW = Date.parse('2026-09-13T12:00:00Z');
const daysAgo = (n) => new Date(NOW - n * 86_400_000).toISOString();

function job(over = {}) {
  return {
    id: over.id ?? Math.random().toString(36).slice(2),
    company: 'Acme',
    title: 'Software Engineer',
    locations: ['Seattle, WA'],
    cities: ['Seattle, WA'],
    countries: ['United States'],
    remote: 'onsite',
    category: 'Software',
    family: 'Software',
    role: 'Software Engineer',
    seniority: 'new-grad',
    level: 'newgrad',
    kind: 'newgrad',
    applyUrl: 'https://jobs.example.com/1',
    url: 'https://trueinterview.io/jobs/1',
    postedAt: daysAgo(1),
    updatedAt: daysAgo(1),
    ...over,
  };
}

const page = (over = {}) =>
  renderListings({
    jobs: [job()],
    now: NOW,
    days: 60,
    noun: 'roles',
    backToTop: 'title',
    product: 'The product line.',
    pointers: ['For the other list, see [there](./README-Global.md)'],
    scopeNote: 'Roles in the United States & Canada.',
    ...over,
  });

/** The rows of the tables in a rendering, without their header and rule. */
const rowsIn = (markdown) => markdown.split('\n').filter((line) => /^\| (?!Company |---)/.test(line));

/** The cells of one row. */
const cellsOf = (line) => line.split(/(?<!\\)\|/).slice(1, -1).map((cell) => cell.replace(/\u2060/g, '').trim());

describe('cells', () => {
  it('prints what a posting says, whatever Markdown would make of it', () => {
    assert.equal(cellText('<script>&'), '&lt;script&gt;&amp;');
    assert.equal(cellText('Engineer | IoT [2027] *new* a_b_c `x` ~y~ $5'), 'Engineer \\| IoT \\[2027\\] \\*new\\* a\\_b\\_c \\`x\\` \\~y\\~ \\$5');
    assert.equal(cellText('one\n\ntwo\tthree '), 'one two three');
    assert.equal(cellText(null), '');
  });

  it('does not let GitHub link an address or turn a word into a picture', () => {
    const blank = '\u200b';
    assert.equal(cellText('see www.acme.com'), `see www.${blank}acme.com`);
    assert.equal(cellText('at https://acme.com'), `at https://${blank}acme.com`);
    assert.equal(cellText('mail jobs@acme.com'), `mail jobs@${blank}acme.com`);
    assert.equal(cellText(':tada: Intern'), `:${blank}tada: Intern`);
    // None of these is an address or a picture.
    assert.equal(cellText('CareerStart@SAS: Spring 2027:Technical'), 'CareerStart@SAS: Spring 2027:Technical');
  });

  it('trims the comma or dash an export left at the end of a title', () => {
    assert.equal(tidyTitle('Test Engineering Co-Op, Spring 2027,'), 'Test Engineering Co-Op, Spring 2027');
    assert.equal(tidyTitle('Software Engineer - '), 'Software Engineer');
    assert.equal(tidyTitle('Engineer (C++)'), 'Engineer (C++)');
  });

  it('refuses a URL that is not http(s), however it is spelled', () => {
    assert.equal(safeUrl('https://x.test/a'), 'https://x.test/a');
    assert.equal(safeUrl('javascript:alert(1)'), null);
    // A scheme may legally carry whitespace and control characters, which is
    // what defeats a hand-written prefix check; parsing does not care.
    assert.equal(safeUrl('java\nscript:alert(1)'), null);
    assert.equal(safeUrl('data:text/html,<script>'), null);
    assert.equal(safeUrl(''), null);
    assert.equal(safeUrl(undefined), null);
  });

  it('says nothing about the age of an undated posting', () => {
    assert.equal(ageLabel(null), '—');
    assert.equal(ageLabel(0), '0d');
    assert.equal(ageLabel(29), '29d');
    assert.equal(ageLabel(30), '1mo');
    assert.equal(ageLabel(213), '7mo');
  });

  it('counts an age in calendar days, so the roles of one day all say the same', () => {
    assert.equal(ageInDays('2026-09-13T00:00:00Z', NOW), 0);
    assert.equal(ageInDays('2026-09-12T23:59:59Z', NOW), 1);
    assert.equal(ageInDays('2026-09-12T00:00:00Z', NOW), 1);
    assert.equal(ageInDays('2026-09-14T03:00:00Z', NOW), 0);
    assert.equal(ageInDays('', NOW), null);
  });

  it('says the countries a remote role is remote in', () => {
    assert.equal(
      locationLabel(job({ remote: 'remote', countries: ['United States', 'Canada'], cities: [] })),
      'Remote (US, Canada)',
    );
    assert.equal(locationLabel(job({ remote: 'remote', countries: ['Other'], cities: [] })), 'Remote');
  });

  it('prints up to three places one per line', () => {
    const label = locationLabel(job({ cities: ['Austin, TX'], locations: ['Austin, TX', 'Boston, MA', 'Denver, CO'] }));
    assert.equal(label, 'Austin, TX<br>Boston, MA<br>Denver, CO');
  });

  it('folds four or more places away, with the count as the summary', () => {
    const label = locationLabel(
      job({ cities: [], locations: ['Austin, TX', 'Boston, MA', 'Denver, CO', 'Omaha, NE', 'Reno, NV'] }),
    );
    assert.equal(
      label,
      '<details><summary><strong>5 locations</strong></summary>' +
        'Austin, TX<br>Boston, MA<br>Denver, CO<br>Omaha, NE<br>Reno, NV</details>',
    );
  });

  it('does not let one posting with hundreds of offices take over the page', () => {
    const locations = Array.from({ length: 200 }, (_, i) => `Town${String.fromCharCode(65 + (i % 26))}${i}, TX`);
    const label = locationLabel(job({ cities: [], locations }));
    assert.ok(label.includes('<strong>200 locations</strong>'));
    assert.ok(label.includes('+175 more'));
  });

  it('prints one place once, whichever way the ATS spelled it', () => {
    // A real row: the same office three times, one of them as a building code.
    const label = locationLabel(
      job({
        cities: [],
        locations: ['Mountain View, CA, USA', 'Mountain View (US-MTV-EMF680)', 'Mountain View, CA, United States'],
      }),
    );
    assert.equal(label, 'Mountain View, CA');
  });

  it('falls back to the country, then to a dash, when the posting names no place', () => {
    assert.equal(locationLabel(job({ cities: [], locations: [], countries: ['Canada'] })), 'Canada');
    assert.equal(locationLabel(job({ cities: [], locations: [], countries: [] })), '—');
  });

  it('says "hybrid" once, after the place', () => {
    assert.equal(
      locationLabel(job({ remote: 'hybrid', cities: [], locations: ['Hybrid (UK)'], countries: ['United Kingdom'] })),
      'UK (hybrid)',
    );
    assert.equal(
      locationLabel(job({ remote: 'hybrid', cities: ['Dublin'], locations: ['Dublin'], countries: ['Ireland'] })),
      'Dublin, Ireland (hybrid)',
    );
  });

  it('escapes a location that tries to close the table', () => {
    const label = locationLabel(job({ cities: [], locations: ['</table>|<script>x</script>'] }));
    assert.ok(!/<(?!br>)/.test(label), label);
    assert.ok(!/(?<!\\)\|/.test(label), label);
  });
});

describe('flags', () => {
  it('reads an advanced degree from the title, and only from the title', () => {
    assert.ok(asksAdvancedDegree('Research Scientist Intern, AI Maps (PhD)'));
    assert.ok(asksAdvancedDegree('Machine Learning Engineering Intern (Masters/PhD)'));
    assert.ok(asksAdvancedDegree("Master's Machine Learning Engineer, Intern"));
    assert.ok(asksAdvancedDegree('Postdoctoral Researcher in Polymer Rheology'));
    assert.ok(!asksAdvancedDegree('Software Engineer Intern'));
  });

  it('does not mistake a word that merely looks like a degree', () => {
    assert.ok(!asksAdvancedDegree('Master Data Analyst'));
    assert.ok(!asksAdvancedDegree('Software Developer, Master Data Management'));
    assert.ok(!asksAdvancedDegree('YPHD Programmer'));
    assert.ok(!asksAdvancedDegree('MBA Enrollment Data Analyst'));
  });

  it("leaves a title alone when a bachelor's is enough", () => {
    assert.ok(!asksAdvancedDegree("Data Science Intern - Bachelor's/Master's"));
    assert.ok(!asksAdvancedDegree('Software Engineering Intern (BS/MS/PhD)'));
  });

  it('marks only what the row can actually evidence', () => {
    assert.equal(markers(job()), '');
    assert.equal(markers(job({ title: 'Research Intern (PhD)' })), '🎓');
    assert.equal(markers(job({ eligibility: ['no_sponsorship', 'clearance_required'] })), '🛂 🛡️');
    assert.equal(markers(job({ eligibility: ['sponsors_visa'] })), '✅');
    // Read and silent, never read, and a word this file does not know.
    for (const eligibility of [[], null, undefined, ['something_new']]) assert.equal(markers(job({ eligibility })), '');
  });

  it('flies the U.S. flag only over a role in the United States', () => {
    const eligibility = ['citizen_only'];
    assert.equal(markers(job({ eligibility })), '🇺🇸');
    assert.equal(markers(job({ eligibility, countries: ['Canada', 'United States'] })), '🇺🇸');
    assert.equal(markers(job({ eligibility, countries: ['Australia'] })), '🪪');
    assert.equal(markers(job({ eligibility, countries: [] })), '🪪');
  });

  it('keeps the mark about the employer out of the role’s own', () => {
    const bigTech = job({ bigTech: true, title: 'Research Intern (PhD)' });
    assert.deepEqual(flagsOf(bigTech).map((flag) => flag.emoji), ['🔥', '🎓']);
    assert.equal(markers(bigTech), '🎓');
  });

  it('calls an employer Big Tech only when the registry says so', () => {
    assert.equal(inSizeCut(segmentOf('Zzz Definitely Not A Real Employer'), BIG_TECH), false);
    assert.equal(inSizeCut({ sector: 'consumer-internet', size: 'mega' }, BIG_TECH), true);
    assert.equal(inSizeCut({ sector: 'banking-finance', size: 'mega' }, BIG_TECH), false);
  });
});

describe('which rows are listed', () => {
  it('keeps a link to the employer or to the ATS it hires through', () => {
    for (const applyUrl of [
      'https://boards.greenhouse.io/acme/jobs/1',
      'https://acme.wd1.myworkdayjobs.com/en-US/careers/job/1',
      'https://jobs.lever.co/acme/1',
      'https://careers.acme.com/positions/1',
    ]) {
      assert.ok(hasDirectApplyLink(job({ applyUrl })), applyUrl);
    }
  });

  it('leaves out a link that lands on a job board', () => {
    for (const applyUrl of [
      'https://www.linkedin.com/jobs/view/4491794194/',
      'https://sg.linkedin.com/jobs/view/1',
      'https://www.indeed.com/viewjob?jk=1',
      'https://uk.indeed.com/viewjob?jk=1',
      'https://www.efinancialcareers.hk/jobs-1',
      'https://www.glassdoor.co.uk/job-listing/1',
      'https://apply.example.com/indeed/r-app/1',
      'https://www.example.com/bbs/thread-1-1-1.html',
      'https://forum.example.com/t/1',
    ]) {
      assert.ok(!hasDirectApplyLink(job({ applyUrl })), applyUrl);
    }
  });

  it('does not mistake an employer whose name contains a board for the board', () => {
    assert.ok(hasDirectApplyLink(job({ applyUrl: 'https://careers.notlinkedin.com/1' })));
    assert.ok(hasDirectApplyLink(job({ applyUrl: 'https://indeedflex.example.com/1' })));
    assert.ok(hasDirectApplyLink(job({ applyUrl: 'https://careers.example.com/jobs/linkedin-ads-engineer' })));
  });

  it('leaves out a row with no usable link at all', () => {
    assert.ok(!hasDirectApplyLink(job({ applyUrl: null })));
    assert.ok(!hasDirectApplyLink(job({ applyUrl: '' })));
    assert.ok(!hasDirectApplyLink(job({ applyUrl: 'javascript:alert(1)' })));
    assert.equal(hostOf('https://WWW.Example.com/x'), 'example.com');
    assert.equal(hostOf('not a url'), '');
  });

  it('lists every board as a bare host, the form the matcher compares', () => {
    for (const host of AGGREGATOR_HOSTS) {
      assert.match(host, /^[a-z0-9-]+(\.[a-z0-9-]+)+$/, host);
      assert.ok(!host.startsWith('www.'), host);
    }
  });

  it('puts an undated posting in no window', () => {
    assert.ok(withinDays(job({ updatedAt: daysAgo(30) }), 30, NOW));
    assert.ok(!withinDays(job({ updatedAt: daysAgo(31) }), 30, NOW));
    assert.ok(!withinDays(job({ updatedAt: null }), 30, NOW));
  });
});

describe('a hiring system that does not show when a role closes', () => {
  it('has its roles listed for fewer days, and no other has', () => {
    const limits = { 'smartrecruiters.com': 14 };
    const at = (host, days) => withinHostLimit(job({ applyUrl: `https://${host}/acme/1`, updatedAt: daysAgo(days) }), limits, NOW);
    assert.ok(at('jobs.smartrecruiters.com', 14));
    assert.ok(!at('jobs.smartrecruiters.com', 15));
    assert.ok(at('jobs.lever.co', 59));
    assert.ok(at('notsmartrecruiters.com', 59));
    assert.ok(withinHostLimit(job({ updatedAt: daysAgo(59) }), undefined, NOW));
  });
});

describe('selection', () => {
  it('anchors a heading the way GitHub does, leading hyphen and all', () => {
    assert.equal(anchorOf('💻 Software Engineering'), '-software-engineering');
    assert.equal(anchorOf('🤖 Data Science, AI & Machine Learning'), '-data-science-ai--machine-learning');
  });

  it('keeps the invisible variation selector, because GitHub keeps it', () => {
    // Checked against github-slugger itself. An emoji that carries U+FE0F
    // loses the emoji and KEEPS the selector, so the anchor opens with a
    // character nothing renders.
    assert.equal(anchorOf('🗂️ By field'), '️-by-field');
    assert.equal(anchorOf('📍 By location'), '-by-location');
  });

  it('folds two rows that lead to the same application form', () => {
    const kept = dedupeByApplication([
      job({ id: 'a', applyUrl: 'https://jobs.example.com/1?utm_source=x' }),
      job({ id: 'b', applyUrl: 'https://jobs.example.com/1/' }),
      job({ id: 'c', applyUrl: 'https://jobs.example.com/2' }),
    ]);
    assert.deepEqual(kept.map((j) => j.id), ['a', 'c']);
  });

  it('never folds rows that have no application URL to compare', () => {
    const kept = dedupeByApplication([job({ id: 'a', applyUrl: null }), job({ id: 'b', applyUrl: null })]);
    assert.equal(kept.length, 2);
  });

  it('folds two rows a reader could not tell apart, and keeps the newer', () => {
    const rows = [
      job({ id: 'new', companyLabel: 'Shield AI', applyUrl: 'https://grnh.se/1' }),
      job({ id: 'old', companyLabel: 'Shield AI', applyUrl: 'https://job-boards.greenhouse.io/shield/jobs/1', title: 'Software Engineer,' }),
      job({ id: 'elsewhere', companyLabel: 'Shield AI', cities: [], locations: ['Boston, MA'] }),
      job({ id: 'other', companyLabel: 'Acme' }),
    ];
    assert.deepEqual(dedupeByRow(rows).map((j) => j.id), ['new', 'elsewhere', 'other']);
  });

  it('keeps two openings on one host, and two whose places differ past what the cell shows', () => {
    const remote = (id, last) =>
      job({ id, remote: 'remote', companyLabel: 'Acme', countries: ['France', 'Germany', 'Spain', last], applyUrl: `https://${id}.example.com/1` });
    const rows = [
      job({ id: 'one', companyLabel: 'Amazon', applyUrl: 'https://www.amazon.jobs/jobs/10621265/intern' }),
      job({ id: 'two', companyLabel: 'Amazon', applyUrl: 'https://www.amazon.jobs/en/jobs/10619681/intern' }),
      remote('three', 'Japan'),
      remote('four', 'United States'),
    ];
    assert.equal(locationLabel(rows[2]), locationLabel(rows[3]));
    assert.equal(dedupeByRow(rows).length, 4);
  });

  it('orders the data file newest first, and totally', () => {
    const rows = [
      job({ id: 'b', company: 'Beta', updatedAt: daysAgo(1) }),
      job({ id: 'a', company: 'Alpha', updatedAt: daysAgo(1) }),
      job({ id: 'c', company: 'Gamma', updatedAt: daysAgo(0) }),
    ];
    assert.deepEqual(sortJobs(rows).map((j) => j.id), ['c', 'a', 'b']);
    assert.deepEqual(sortJobs([...rows].reverse()).map((j) => j.id), ['c', 'a', 'b']);
  });

  it('orders a table by day, then keeps one employer on consecutive rows', () => {
    const at = (iso) => new Date(iso).toISOString();
    const rows = [
      job({ id: '1', company: 'Acme', title: 'B', updatedAt: at('2026-09-12T23:00:00Z') }),
      job({ id: '2', company: 'Globex', title: 'A', updatedAt: at('2026-09-12T12:00:00Z') }),
      job({ id: '3', company: 'Acme', title: 'A', updatedAt: at('2026-09-12T01:00:00Z') }),
      job({ id: '4', company: 'Zeta', title: 'A', updatedAt: at('2026-09-13T01:00:00Z') }),
      job({ id: '5', company: 'Old', title: 'A', updatedAt: null }),
    ];
    assert.deepEqual(sortForDisplay(rows).map((j) => j.id), ['4', '3', '1', '2', '5']);
    assert.deepEqual(sortForDisplay([...rows].reverse()).map((j) => j.id), ['4', '3', '1', '2', '5']);
    // Read down the column, the ages never go back.
    const hours = [5, 14, 20, 31, 35, 36, 47, 60, 61];
    const spread = hours.map((n, i) => job({ id: `${i}`, company: 'ZYXWVUTSR'[i], updatedAt: new Date(NOW - n * 3_600_000).toISOString() }));
    const ages = sortForDisplay(spread).map((row) => ageInDays(row.updatedAt, NOW));
    assert.deepEqual(ages, [...ages].sort((a, b) => a - b));
  });

  it('puts a role open in two regions in the home list', () => {
    const { home, elsewhere } = splitByRegion(
      [job({ id: 'both', countries: ['Canada', 'United Kingdom'] })],
      ['United States', 'Canada'],
    );
    assert.equal(home.length, 1);
    assert.equal(elsewhere.length, 0);
  });

  it('sends a role with no country to the global list, not the home one', () => {
    const rows = [job({ id: 'nowhere', countries: [] }), job({ id: 'other', countries: ['Other'] })];
    const { home, elsewhere } = splitByRegion(rows, ['United States', 'Canada']);
    assert.equal(home.length, 0);
    assert.equal(elsewhere.length, 2);
    assert.ok(countryUnknown(rows[0]));
    assert.ok(countryUnknown(rows[1]));
  });
});

describe('the table', () => {
  const table = (jobs, over = {}) => renderTable(jobs, { now: NOW, ...over });
  const heads = (markdown) => cellsOf(markdown.split('\n')[0]);

  it('has the five columns, in order, and two more when it is asked for them', () => {
    assert.deepEqual(heads(table([job()])), ['Company', 'Role', 'Location', 'Application', 'Age']);
    assert.deepEqual(heads(table([job()], { term: true, pay: true })), ['Company', 'Role', 'Location', 'Term', 'Pay', 'Application', 'Age']);
  });

  it('gives every row as many cells as the header, whatever its title holds', () => {
    const out = table(
      [job(), job({ title: 'A | B || C \\| D', company: 'X | Y' }), job({ title: '', company: '', cities: [], locations: [], countries: [] })],
      { term: true, pay: true },
    );
    for (const line of out.split('\n')) assert.equal(cellsOf(line).length, 7, line);
  });

  it('repeats a company as ↳ and names it again when it changes', () => {
    const out = rowsIn(table([job({ company: 'Acme' }), job({ company: 'Acme' }), job({ company: 'Globex' })]));
    assert.deepEqual(out.map((line) => cellsOf(line)[0]), ['**Acme**', '↳', '**Globex**']);
  });

  it('prints the employer’s mark before its name and the role’s after its title', () => {
    const [company, role] = cellsOf(rowsIn(table([job({ title: 'Research Intern (PhD)', bigTech: true })]))[0]);
    assert.equal(company, '🔥 **Acme**');
    assert.equal(role, 'Research Intern (PhD) 🎓');
  });

  it('prints the term and the pay as the posting gives them, or an empty cell', () => {
    const pay = { min: 45, max: 60, currency: 'USD', period: 'hour', stated: true };
    const [first, second] = rowsIn(table([job({ title: 'Co-Op, Spring 2027', pay }), job()], { term: true, pay: true }));
    assert.deepEqual(cellsOf(first).slice(3, 5), ['Spring 2027', '$45–60/hr']);
    assert.deepEqual(cellsOf(second).slice(3, 5), ['', '']);
  });

  it('sends the button to the employer and the icon to the role on the site', () => {
    const out = table([job({ applyUrl: 'https://jobs.example.com/1?a=1&b=2' })]);
    assert.ok(
      out.includes(
        `| [![Apply](${APPLY_BUTTON})](https://jobs.example.com/1?a=1&b=2) [![TrueInterview](${SITE_ICON})](https://trueinterview.io/jobs/1) |`,
      ),
    );
    // Exactly two links per row: the title is not one of them.
    assert.equal(out.match(/\]\(https:/g).length, 2);
  });

  it('writes a link nothing inside it can end', () => {
    const out = table([job({ applyUrl: 'https://jobs.example.com/a(b)|c' })]);
    assert.ok(out.includes('](https://jobs.example.com/a%28b%29%7Cc)'), out);
  });

  it('tags the site icon with the campaign and leaves the employer button alone', () => {
    const tag = 'utm_source=github&utm_medium=repo&utm_campaign=summer-2027-tech-internships';
    const out = table([job({ applyUrl: 'https://jobs.example.com/1?a=1&b=2' })], { campaign: 'summer-2027-tech-internships' });
    assert.ok(out.includes(`(https://trueinterview.io/jobs/1?${tag})`));
    assert.ok(out.includes('(https://jobs.example.com/1?a=1&b=2)'));
    assert.ok(!table([job()]).includes('utm_'));
  });

  it('siteUrl keeps existing parameters and the fragment, and only touches the site', () => {
    assert.equal(
      siteUrl('https://trueinterview.io/jobs/1?ref=a#x', 'summer-2027-tech-internships'),
      'https://trueinterview.io/jobs/1?ref=a&utm_source=github&utm_medium=repo&utm_campaign=summer-2027-tech-internships#x',
    );
    assert.equal(siteUrl('https://jobs.example.com/1', 'summer-2027-tech-internships'), 'https://jobs.example.com/1');
    assert.equal(siteUrl('https://trueinterview.io/jobs/1', undefined), 'https://trueinterview.io/jobs/1');
    assert.equal(siteUrl('not a url', 'summer-2027-tech-internships'), 'not a url');
  });

  it('renders an unlinkable URL as nothing rather than a dead link', () => {
    const out = table([job({ applyUrl: 'javascript:alert(1)', url: 'javascript:alert(2)' })]);
    assert.ok(!out.includes('javascript:'));
    assert.equal(cellsOf(rowsIn(out)[0])[3], '—');
  });

  it('escapes a hostile title instead of rendering it', () => {
    const out = table([job({ title: 'SWE <img src=x onerror=alert(1)> [x](javascript:alert(1))' })]);
    assert.ok(!out.includes('<img'));
    assert.ok(out.includes('&lt;img src=x onerror=alert(1)&gt; \\[x\\](javascript:alert(1))'));
  });

  it('puts every row on one line, ending in its age', () => {
    const rows = rowsIn(table([job({ updatedAt: daysAgo(5) }), job({ updatedAt: null })]));
    assert.equal(rows.length, 2);
    assert.ok(rows[0].endsWith('| 5d |'));
    assert.ok(rows[1].endsWith('| — |'));
  });

  it('renders nothing at all for no rows, rather than an empty table', () => {
    assert.equal(table([]), '');
  });
});

describe('the page', () => {
  const rows = [
    job({ id: 'new', company: 'Acme', family: 'Software', updatedAt: daysAgo(2) }),
    job({ id: 'old', company: 'Oldco', family: 'Software', updatedAt: daysAgo(40) }),
    job({ id: 'ml', company: 'Globex', family: 'Data & AI', updatedAt: daysAgo(3), bigTech: true }),
    job({ id: 'none', company: 'Undated', family: 'Software', updatedAt: null }),
  ];

  it('links its index at anchors the headings actually have', () => {
    const out = page({ jobs: rows });
    const linked = [...out.matchAll(/\]\(#([^)]+)\)\*\* \(/g)].map((m) => m[1]);
    const headings = [...out.matchAll(/^## (.+)$/gm)].map((m) => anchorOf(m[1]));
    assert.ok(linked.length >= 2);
    for (const anchor of linked) assert.ok(headings.includes(anchor), `no heading for #${anchor}`);
  });

  it('counts the headline, the index and the tables over the same rows', () => {
    const out = page({ jobs: rows, days: 60 });
    assert.ok(out.includes('### Browse 3 roles by category'));
    assert.ok(out.includes('(2)') && out.includes('(1)'));
    assert.equal(rowsIn(out).length, 3);
  });

  it('says how many roles of a section went up today', () => {
    const out = page({ jobs: [...rows, job({ id: 'today', updatedAt: daysAgo(0) })] });
    assert.match(out, /Software Engineering\]\(#-software-engineering\)\*\* \(3\) · 1 new today$/m);
    assert.match(out, /Machine Learning\]\([^)]+\)\*\* \(1\)$/m);
  });

  it('has a Pay column only when enough of its roles state their pay', () => {
    const pay = { min: 45, max: 60, currency: 'USD', period: 'hour', stated: true };
    const list = (paid) => Array.from({ length: 10 }, (_, i) => job({ id: `p${i}`, title: `Engineer ${i}`, pay: i < paid ? pay : null }));
    assert.ok(page({ jobs: list(2) }).includes('| Location | Pay | Application |'));
    assert.ok(page({ jobs: list(2) }).includes('Pay is read from the posting.'));
    assert.ok(!page({ jobs: list(1) }).includes('| Pay |'));
    assert.ok(!page({ jobs: list(1) }).includes('Pay is read from the posting.'));
  });

  it('narrows by age, dropping the oldest and stating the window', () => {
    const out = page({ jobs: rows, days: 30 });
    assert.ok(out.includes('### Browse 2 roles by category'));
    assert.ok(!out.includes('Oldco'));
    assert.ok(out.includes('Posted in the last 30 days'));
    assert.ok(out.includes('Roles in the United States & Canada.'));
  });

  it('prints the top matter in order: index, product, legend, pointers, window, tables', () => {
    const out = page({ jobs: rows });
    const order = ['### Browse', 'The product line.', '## Legend', 'Looking for something else?', 'Posted in the last', '| Company |'];
    const positions = order.map((needle) => out.indexOf(needle));
    assert.ok(positions.every((at) => at !== -1), JSON.stringify(positions));
    assert.deepEqual([...positions].sort((a, b) => a - b), positions);
  });

  it('puts in the legend only the marks a printed row carries', () => {
    const fire = page({ jobs: rows });
    assert.ok(fire.includes('- 🔥 '));
    for (const emoji of ['🎓', '🛂', '🇺🇸', '🪪', '🛡️', '✅']) assert.ok(!fire.includes(emoji), emoji);
    assert.ok(!page({ jobs: [job()] }).includes('## Legend'));
    // A mark on a role too old for the page is on no row of it either.
    assert.ok(!page({ jobs: [job(), job({ updatedAt: daysAgo(40), eligibility: ['no_sponsorship'] })], days: 30 }).includes('🛂'));
  });

  it('says what a missing mark means as soon as one is there to miss', () => {
    const silence = 'A role without a visa or citizenship mark';
    assert.ok(page({ jobs: [job({ eligibility: ['no_sponsorship'] }), job()] }).includes(silence));
    assert.ok(!page({ jobs: rows }).includes(silence));
  });

  it('has none of the things the page used to send a reader away to', () => {
    const out = page({ jobs: rows });
    assert.ok(!out.includes('lists/'));
    assert.ok(!out.includes('<details><summary>Show'));
    assert.ok(!out.includes('Posting the most'));
  });

  it('says the list is empty rather than rendering an empty page', () => {
    const out = page({ jobs: [job({ updatedAt: daysAgo(90) })], days: 30 });
    assert.ok(out.includes('_No roles with a direct application link were posted in the last 30 days._'));
    assert.equal(rowsIn(out).length, 0);
    assert.ok(out.startsWith(BLOCK_START));
    assert.ok(out.endsWith(BLOCK_END));
  });
});

describe('the byte budget', () => {
  const many = Array.from({ length: 600 }, (_, i) =>
    job({ id: `r${i}`, company: `Company ${i}`, updatedAt: daysAgo(i % 60) }),
  );
  const render = (days) => page({ jobs: many, days });

  it('stays under what GitHub will finish rendering', () => {
    assert.ok(README_MAX_BYTES < GITHUB_RENDER_LIMIT);
    assert.ok(README_MAX_BYTES <= 500_000);
  });

  it('keeps the whole window when it fits', () => {
    assert.equal(fitWindow({ maxDays: 60, maxBytes: 10_000_000, render }), 60);
  });

  it('narrows to the widest window that fits, by age and never by sample', () => {
    const maxBytes = 100_000;
    const days = fitWindow({ maxDays: 60, maxBytes, render });
    assert.ok(days >= 1 && days < 60);
    assert.ok(Buffer.byteLength(render(days), 'utf8') <= maxBytes);
    assert.ok(Buffer.byteLength(render(days + 1), 'utf8') > maxBytes);
    // Every row inside the window is on the page: nothing was sampled out.
    const expected = many.filter((row) => withinDays(row, days, NOW)).length;
    assert.equal(rowsIn(render(days)).length, expected);
  });

  it('finds that window whether or not the older roles state their pay', () => {
    const paid = { min: 40, max: 60, currency: 'USD', period: 'hour', stated: true };
    const rows = Array.from({ length: 200 }, (_, i) => job({ id: `p${i}`, company: `Employer ${i}`, updatedAt: daysAgo(i % 40), pay: i % 40 < 10 ? paid : null }));
    const at = (days) => page({ jobs: rows, days });
    const sizes = Array.from({ length: 40 }, (_, i) => Buffer.byteLength(at(i + 1), 'utf8'));
    for (const maxBytes of [sizes[5], sizes[12], sizes[25]]) {
      assert.equal(fitWindow({ maxDays: 40, maxBytes, render: at }), sizes.filter((size) => size <= maxBytes).length);
    }
  });

  it('fails the run rather than publishing a page no window can fit', () => {
    assert.throws(() => fitWindow({ maxDays: 60, maxBytes: 500, render }), /over the 500-byte budget/);
  });
});

describe('writing the file', () => {
  const file = `# Title\n\nIntro a human wrote.\n\n${BLOCK_START}\nold\n${BLOCK_END}\n\nFooter a human wrote.\n`;

  it('replaces only what is between the markers', () => {
    const next = replaceBlock(file, `${BLOCK_START}\nnew\n${BLOCK_END}`);
    assert.ok(next.includes('Intro a human wrote.'));
    assert.ok(next.includes('Footer a human wrote.'));
    assert.ok(next.includes('new'));
    assert.ok(!next.includes('old'));
  });

  it('refuses a file whose markers are gone, rather than appending a second list', () => {
    assert.throws(() => replaceBlock('# Title\n\nno markers\n', 'block'), /markers are missing/);
  });

  it('says the same all day, and brings its ages up to date the next', () => {
    const rows = [job({ id: 'a', updatedAt: daysAgo(0) }), job({ id: 'b', company: 'Globex', updatedAt: daysAgo(9) })];
    const noon = page({ jobs: rows, now: NOW });
    assert.match(noon, / · 1 new today$/m);
    assert.equal(page({ jobs: rows, now: NOW + 11 * 3_600_000 }), noon);
    const tomorrow = page({ jobs: rows, now: NOW + 86_400_000 });
    assert.doesNotMatch(tomorrow, /new today/);
    assert.match(tomorrow, /\| 10d \|$/m);
  });
});

describe('one employer, one name', () => {
  it('collapses the spellings one employer reaches the catalog under', () => {
    assert.equal(companyLabel('Spacex'), 'SpaceX');
    assert.equal(companyLabel('SpaceX'), 'SpaceX');
    assert.equal(companyKey('Spacex'), companyKey('SpaceX'));
    assert.equal(companyKey('Openai'), 'openai');
  });

  it('leaves a name the catalog stored as authored exactly as it was written', () => {
    assert.equal(companyLabel('Susquehanna International Group'), 'Susquehanna International Group');
    assert.equal(companyLabel('Ci&t'), 'Ci&t');
    assert.equal(companyKey('Ci&t'), 'ci-and-t');
  });

  it('title-cases only the names that arrived with no casing at all', () => {
    assert.equal(companyLabel('applied intuition'), 'applied intuition');
    assert.equal(companyLabel('applied-intuition'), 'Applied Intuition');
    assert.equal(companyLabel(''), '');
  });
});

describe('the name a row prints', () => {
  it('leaves off how a company is registered', () => {
    for (const [raw, printed] of [
      ['BAE Systems, Inc.', 'BAE Systems'],
      ['Podium Systems Private Limited', 'Podium Systems'],
      ['ROHDE & SCHWARZ GmbH & Co. KG', 'ROHDE & SCHWARZ'],
      ['Audi Motorsport AG', 'Audi Motorsport'],
      ['Hewlett Packard Enterprise | HPE', 'Hewlett Packard Enterprise'],
      // What is left would not be the name.
      ['SAS', 'SAS'],
      ['The Nuclear Company', 'The Nuclear Company'],
      ['Fox Corporation', 'Fox Corporation'],
    ]) {
      assert.equal(tradingName(raw), printed, raw);
    }
  });

  it('gives a name that came without capitals its own, or the ones a person settled', () => {
    assert.equal(tradingName('parallel-systems'), 'Parallel Systems');
    assert.equal(tradingName('geoquip marine'), 'Geoquip Marine');
    assert.equal(tradingName('raft-company-website'), 'Raft');
    assert.equal(tradingName('thyssenkrupp'), 'thyssenkrupp');
  });

  it('is one name for every spelling the list holds, whichever row came first', () => {
    const spellings = ['SharkNinja', 'Sharkninja', 'Lucidmotors', 'Lucid Motors', 'Intel', 'Intel Corporation', 'Fox Corporation', 'WSP', 'wsp'];
    const printed = ['SharkNinja', 'SharkNinja', 'Lucid Motors', 'Lucid Motors', 'Intel', 'Intel', 'Fox Corporation', 'WSP', 'WSP'];
    for (const list of [spellings, [...spellings].reverse()]) {
      const names = displayNames(list);
      assert.deepEqual(spellings.map((raw) => names.get(raw)), printed);
    }
  });

  it('keeps two names apart when neither is written in Latin letters', () => {
    const names = displayNames(['株式会社アルファ', '株式会社ベータ', '']);
    assert.equal(names.get('株式会社アルファ'), '株式会社アルファ');
    assert.equal(names.get('株式会社ベータ'), '株式会社ベータ');
    assert.equal(names.get(''), '');
  });
});

describe('the company registry', () => {
  it('answers for a company it has never heard of, without guessing', () => {
    assert.deepEqual(segmentOf('Zzz Definitely Not A Real Employer'), { sector: null, size: null });
    assert.deepEqual(segmentOf(''), { sector: null, size: null });
  });

  it('knows a company by its name, however it is registered', () => {
    assert.deepEqual(segmentOf('Intel Corporation'), segmentOf('Intel'));
    assert.deepEqual(segmentOf('Synopsys Inc'), segmentOf('Synopsys'));
    assert.notEqual(segmentOf('Intel').size, null);
  });

  it('is keyed on the slug every other surface files a company under', () => {
    // A registry key that is not what `companyKey` produces is an entry that
    // will never be found, and nothing anywhere would report it.
    for (const key of Object.keys(COMPANY_SEGMENTS)) {
      assert.equal(companyKey(key), key, `${key} is not a canonical company key`);
    }
  });

  it('still knows a company once its name is settled by hand', () => {
    for (const [raw, label] of COMPANY_LABELS) {
      const key = raw.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      assert.ok(!COMPANY_SEGMENTS[key] || COMPANY_SEGMENTS[companyKey(label)], `${raw} → ${label}`);
    }
  });

  it('only ever records a sector and a size the taxonomy defines', () => {
    const sectors = new Set(SECTORS.map((sector) => sector.id));
    const sizes = new Set(SIZES.map((size) => size.id));
    for (const [key, entry] of Object.entries(COMPANY_SEGMENTS)) {
      assert.ok(entry.sector === null || sectors.has(entry.sector), `${key}: unknown sector ${entry.sector}`);
      assert.ok(entry.size === null || sizes.has(entry.size), `${key}: unknown size ${entry.size}`);
    }
  });

  it('takes a size cut over technology sectors only', () => {
    const cut = { id: 'big-tech', sizes: ['mega'] };
    assert.equal(inSizeCut({ sector: 'consumer-internet', size: 'mega' }, cut), true);
    // A 10,000-person employer that is not a technology company: big, not Big Tech.
    assert.equal(inSizeCut({ sector: 'engineering-services', size: 'mega' }, cut), false);
    // An employer whose headcount nobody could establish is in no size cut.
    assert.equal(inSizeCut({ sector: 'consumer-internet', size: null }, cut), false);
    assert.equal(inSizeCut({ sector: null, size: 'mega' }, cut), false);
  });

  it('reports how much of a set it actually covers', () => {
    const rows = [job({ company: 'Google' }), job({ company: 'Zzz Not Real Ltd' }), job({ company: '***' })];
    const cover = coverage(rows);
    assert.equal(cover.rows, 3);
    assert.equal(cover.companies, 3);
    assert.ok(cover.companiesClassified <= cover.companies);
  });
});
