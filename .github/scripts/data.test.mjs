// The parts of a row that are data rather than prose: the pay it prints, the
// row listings.json carries, and the table listings.csv is.

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { dataFile, publicRow } from './fetch.mjs';
import { renderCsv } from './lib/csv.mjs';
import { payLabel } from './lib/pay.mjs';

const pay = (over, countries = ['United States']) =>
  payLabel({ countries, pay: { min: 45, max: 60, currency: 'USD', period: 'hour', stated: true, ...over } });

describe('pay', () => {
  it('prints a range with one currency symbol and its period', () => {
    assert.equal(pay({}), '$45–60/hr');
    assert.equal(pay({ min: 22.5, max: 24 }), '$22.50–24/hr');
    assert.equal(pay({ min: 120_000, max: 149_500, period: 'year' }), '$120K–149.5K/yr');
    assert.equal(pay({ min: 25, max: null, currency: 'CAD' }, ['Canada']), 'C$25/hr');
    assert.equal(pay({ min: 6372, max: 7004, currency: 'CHF', period: 'month' }, ['Switzerland']), 'CHF 6,372–7,004/mo');
    assert.equal(pay({ min: 40, max: 40 }), '$40/hr');
  });

  it('prints nothing when the posting states none', () => {
    assert.equal(payLabel({ countries: [] }), '');
    assert.equal(payLabel({ countries: [], pay: null }), '');
    assert.equal(pay({ period: 'project' }), '');
    assert.equal(pay({ min: 0 }), '');
    assert.equal(pay({ min: 60, max: 45 }), '');
  });

  it('prints nothing rather than a figure no such job pays', () => {
    // All read out of real postings: a yearly figure without its comma, a
    // travel percentage, a biweekly figure filed as monthly.
    assert.equal(pay({ min: 360, max: 490 }), '');
    assert.equal(pay({ min: 11, max: 25 }), '');
    assert.equal(pay({ min: 1635, max: 3185, period: 'month' }), '');
    // Two unrelated numbers are not a range.
    assert.equal(pay({ min: 20, max: 95 }), '');
  });

  it('allows a lower figure where wages are lower', () => {
    assert.equal(pay({ min: 1200, max: 1500, currency: 'EUR', period: 'month' }, ['Spain']), '€1,200–1,500/mo');
    assert.equal(pay({ min: 30_000, max: 50_000, currency: 'INR', period: 'month' }, ['India']), '₹30K–50K/mo');
  });
});

const row = (over = {}) => ({
  id: 'abc',
  company: 'Acme, Inc.',
  companyLabel: 'Acme',
  title: 'Software Engineer Intern, Summer 2027',
  locations: ['Austin, TX'],
  cities: [],
  countries: ['United States'],
  remote: 'hybrid',
  category: 'Software',
  family: 'Software',
  role: 'Software Engineer',
  seniority: 'intern',
  level: 'intern',
  kind: 'intern',
  sponsorship: null,
  source: 'some-board',
  applyUrl: 'https://careers.acme.com/1',
  url: 'https://trueinterview.io/jobs/acme-1',
  postedAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-02T00:00:00.000Z',
  ...over,
});

describe('listings.json', () => {
  it('carries the fields it names and no other', () => {
    const published = publicRow(row({ eligibility: ['no_sponsorship'], somethingNew: 1 }));
    assert.ok(!('source' in published));
    assert.ok(!('sponsorship' in published));
    assert.ok(!('somethingNew' in published));
    assert.deepEqual(published.eligibility, ['no_sponsorship']);
    // A field the API does not send yet is left out rather than published empty.
    assert.ok(!('pay' in published));
  });

  it('links to the employer or to nothing', () => {
    assert.equal(publicRow(row()).applyUrl, 'https://careers.acme.com/1');
    assert.equal(publicRow(row({ applyUrl: 'https://www.linkedin.com/jobs/view/1' })).applyUrl, null);
  });

  it('does not tell the employer a job board sent the reader', () => {
    for (const [url, clean] of [
      ['https://ats.example.com/jobs/1?jobSite=Indeed', 'https://ats.example.com/jobs/1'],
      ['https://acme.com/careers?gnk=job&gni=8a78&gns=Indeed+Free', 'https://acme.com/careers?gnk=job&gni=8a78'],
      ['https://acme.com/job?s=LinkedIn&id=7#apply', 'https://acme.com/job?id=7#apply'],
      ['https://acme.com/job?indeed-apply-token=73a2&id=7', 'https://acme.com/job?id=7'],
      // The board's name inside the job's own number is part of the number.
      ['https://acme.com/job?code=ACME-INDEED1-2573&from=site', 'https://acme.com/job?code=ACME-INDEED1-2573&from=site'],
    ]) {
      assert.equal(publicRow(row({ applyUrl: url })).applyUrl, clean);
    }
  });

  it('is one row per line, and still JSON', () => {
    const file = dataFile({ source: 'https://api.test', query: { kind: 'intern' }, listings: [publicRow(row()), publicRow(row({ id: 'b' }))] });
    const parsed = JSON.parse(file);
    assert.equal(parsed.count, 2);
    assert.deepEqual(parsed.listings.map((entry) => entry.id), ['abc', 'b']);
    assert.equal(file.split('\n').filter((line) => line.includes('"id"')).length, 2);
    assert.deepEqual(JSON.parse(dataFile({ source: 's', listings: [] })).listings, []);
  });
});

describe('listings.csv', () => {
  /** The file as rows of named cells, read the way a spreadsheet reads it. */
  const parse = (csv) => {
    const lines = csv.trimEnd().split('\n').map((line) => [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map((m) => (m[1] ?? m[2]).replaceAll('""', '"')));
    return lines.slice(1).map((cells) => Object.fromEntries(lines[0].map((name, at) => [name, cells[at]])));
  };

  it('says about a role what the page says', () => {
    const [printed] = parse(renderCsv([row({ eligibility: ['no_sponsorship'], bigTech: true, pay: { min: 45, max: 60, currency: 'USD', period: 'hour' } })], { term: true }));
    assert.deepEqual(printed, {
      company: 'Acme',
      role: 'Software Engineer Intern, Summer 2027',
      category: 'Software Engineering',
      location: 'Austin, TX',
      country: 'United States',
      work_mode: 'Hybrid',
      term: 'Summer 2027',
      pay: '$45–60/hr',
      marks: 'Big Tech; No visa sponsorship',
      posted: '2026-12-02',
      apply: 'https://careers.acme.com/1',
      trueinterview: 'https://trueinterview.io/jobs/acme-1',
    });
  });

  it('has a term column only where it is asked for', () => {
    assert.ok(!('term' in parse(renderCsv([row()]))[0]));
  });

  it('keeps a title that holds a comma, a quote or a line break in its own cell', () => {
    const [printed] = parse(renderCsv([row({ title: 'Engineer, "Platform"\nIntern' })]));
    assert.equal(printed.role, 'Engineer, "Platform" Intern');
    assert.equal(printed.company, 'Acme');
  });

  it('never hands a spreadsheet a formula', () => {
    for (const title of ['=HYPERLINK("https://x.test")', '+1 Engineer', '-1 Engineer', '@SUM(A1)']) {
      assert.ok(parse(renderCsv([row({ title })]))[0].role.startsWith("'"), title);
    }
  });
});
