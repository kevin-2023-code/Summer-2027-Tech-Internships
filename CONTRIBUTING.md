# Contributing

This list is **generated**. Once an hour a workflow reads the public
[TrueInterview jobs API](https://trueinterview.io/developers/api?utm_source=github&utm_medium=repo&utm_campaign=summer-2027-tech-internships), writes
[`listings.json`](./.github/scripts/listings.json) and re-renders the README files and
[`listings.csv`](./listings.csv). Nobody types a row into a table, so there is no "add a job" pull
request to make — a hand-edited row is overwritten by the next run.

## Adding a role, or fixing one

Open an issue with one of the two forms:

* [**New role**](../../issues/new?template=new_role.yml) — a real opening that is not on the list.
  It needs the link to the employer's own posting.
* [**Edit role**](../../issues/new?template=edit_role.yml) — a role that has closed, or a row with
  the wrong company, location, pay, mark, category or link.

Both are handled at the source, in the catalog, and reach this list on the next hourly run.

## Which roles are listed

A role in the catalog is printed when all of these hold:

1. **It has a direct link to the employer's own application page** — a careers site, or the
   applicant-tracking system the employer hires through. A role whose only link goes to LinkedIn,
   Indeed or another job board is left out
   ([`AGGREGATOR_HOSTS`](./.github/scripts/lib/select.mjs)).
2. **It is in one of the six sections**: Software Engineering; Data Science, AI & Machine Learning;
   Quantitative Finance; Hardware & Electrical Engineering; Product & Design; Mechanical,
   Manufacturing & Other Engineering. IT support, civil engineering and building design are not
   listed ([`sections.mjs`](./.github/scripts/lib/sections.mjs)).
3. **Its term is not over.** A title that names a winter, spring or fall term goes to
   [README-Off-Season.md](./README-Off-Season.md), from every country. A summer role, and one whose
   title names no term, stays on the other two pages
   ([`terms.mjs`](./.github/scripts/lib/terms.mjs)).
4. **It is in the file's region**: the United States and Canada in [README.md](./README.md),
   everywhere else — and roles whose country could not be read — in
   [README-Global.md](./README-Global.md).
5. **It is inside the age window.** The window starts at the 60 days the API serves and is
   shortened, a day at a time, until the file fits under GitHub's rendering limit. The oldest roles
   go first; nothing is sampled. Each README states the window it ended up with. A role on
   SmartRecruiters is listed for 14 days, because the catalog cannot see there that a role has
   closed (`maxAgeDaysByHost` in [`config.json`](./.github/scripts/config.json)).

An opening the catalog holds twice is printed once. [`listings.csv`](./listings.csv) has the same
roles as the README files, in one table. `listings.json` is not filtered: it carries every one of
the internships the query returned, with `applyUrl` empty where the only link is a job board's.

## What the marks mean

* 🔥 — the employer is in the [company registry](./.github/scripts/lib/company-registry.mjs) as a
  technology company with 10,000+ employees. To add or correct an employer, change its entry there:
  `'ramp': { sector: 'fintech', size: 'large' }`. The key is what `companyKey()` returns, the
  sectors and sizes are listed in [`segments.mjs`](./.github/scripts/lib/segments.mjs), and if you
  are not sure of either, leave the employer out — an unlisted company is simply not marked.
* 🛂 🇺🇸 🪪 🛡️ ✅ — what the posting says about visa sponsorship, citizenship and security clearance.
  They come from the API's `eligibility` field, which is empty when the posting says nothing.
* 🎓 — the title itself asks for a Master's or a PhD.

**Pay** is the figure in the posting. One outside what such a job can pay is left blank, because it
is more likely to have been misread ([`pay.mjs`](./.github/scripts/lib/pay.mjs)).

There is no "closed" mark. A role leaves the list when the catalog sees that its posting has ended,
and the catalog does not see every one at once. If you open a role that has closed, the
[Edit role](../../issues/new?template=edit_role.yml) form is the fastest way to have it taken off.

## Changing the generator

Pull requests against `.github/scripts/` are welcome. There are no dependencies to install.

```bash
node --test .github/scripts/*.test.mjs   # the tests CI runs (includes a link and size check)
node .github/scripts/fetch.mjs           # re-read the catalog (network)
node .github/scripts/render.mjs          # re-render from the committed listings.json (no network)
```

Four things to know first:

1. **`render.mjs` reads `listings.json`, never the network**, so the layout can be worked on
   against the committed snapshot.
2. **Only what is between the `LISTINGS:START` / `LISTINGS:END` markers is generated.** The lines
   above and below them are hand-written and survive every run.
3. **A failed read never publishes an empty list.** `fetch.mjs` throws instead of writing one, and
   refuses a read that has collapsed to under half of the committed list.
4. **Nothing is written over budget.** GitHub stops rendering a Markdown file at 512,000 bytes, so
   `render.mjs` narrows the window until each README is under 490,000, and fails the run if it
   cannot.

The data is also available directly:

```bash
curl 'https://trueinterview.io/api/v1/jobs?kind=intern&family=tech&limit=50'
```

## Setting up a fork

The hourly run commits to the repository, so GitHub Actions needs write permission:
Settings → Actions → General → Workflow permissions → **Read and write permissions**. The API needs
no key. Scheduled workflows run from the default branch only.
