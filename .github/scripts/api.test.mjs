// How the catalog is walked: by the cursor the API hands back, and by page
// number only where it hands none back.
//
// The page walk is an offset the API pays for row by row. Past a few thousand
// rows a read ran over the API's timeout and answered 503, which failed most
// hourly runs in early December 2026; the cursor costs the same at any depth.

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { fetchAllJobs } from './lib/api.mjs';

/** A fake API: `pages` is the list of pages it serves, in order. */
function fakeApi(pages, { cursors }) {
  const seen = [];
  const fetchImpl = async (url) => {
    seen.push(new URL(url));
    const at = seen.length - 1;
    const rows = pages[at] ?? [];
    const hasMore = at < pages.length - 1;
    const page = { page: at + 1, limit: 50, total: pages.flat().length, hasMore, totalExact: true };
    if (cursors) page.nextCursor = hasMore ? `c${at + 1}` : null;
    return new Response(JSON.stringify({ ok: true, data: { jobs: rows.map((id) => ({ id })), page } }), { status: 200 });
  };
  return { fetchImpl, seen };
}

describe('fetchAllJobs', () => {
  it('follows the cursor after the first page', async () => {
    const { fetchImpl, seen } = fakeApi([['a', 'b'], ['c'], ['d']], { cursors: true });
    const { jobs, pages } = await fetchAllJobs({ kind: 'newgrad' }, { base: 'https://api.test', fetchImpl });
    assert.deepEqual(jobs.map((j) => j.id), ['a', 'b', 'c', 'd']);
    assert.equal(pages, 3);
    assert.equal(seen[0].searchParams.get('page'), '1');
    assert.equal(seen[0].searchParams.get('cursor'), null);
    assert.equal(seen[1].searchParams.get('cursor'), 'c1');
    assert.equal(seen[1].searchParams.get('page'), null);
    assert.equal(seen[2].searchParams.get('cursor'), 'c2');
    assert.equal(seen[2].searchParams.get('kind'), 'newgrad');
  });

  it('counts pages where the API hands back no cursor', async () => {
    const { fetchImpl, seen } = fakeApi([['a'], ['b'], ['c']], { cursors: false });
    const { jobs } = await fetchAllJobs({}, { base: 'https://api.test', fetchImpl });
    assert.deepEqual(jobs.map((j) => j.id), ['a', 'b', 'c']);
    assert.deepEqual(seen.map((u) => u.searchParams.get('page')), ['1', '2', '3']);
    assert.ok(seen.every((u) => !u.searchParams.has('cursor')));
  });
});
