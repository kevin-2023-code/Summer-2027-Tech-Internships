// The term an internship runs in, as its title gives it.
//
// The list is a summer list, and employers post winter, spring and fall
// internships and co-ops into the same catalog all year. A reader looking for
// one is not looking for the other, so a title that names its term and does not
// mean the summer goes to README-Off-Season.md, with the term in a column of
// its own. A title that names none stays on the summer list: most summer
// postings do not say so, and a guess would hide them.
//
// Read from the title only, and written in as many ways as there are employers:
//
//   Fall/Spring 2027    Winter '27    2027 Spring Co-Op    [Spring 2027]
//   Jan '27 Start       (January - August 2027)            June 2027 Co-Op

const SEASONS = ['Winter', 'Spring', 'Summer', 'Fall'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const YEAR = "(?:20|['’])(\\d\\d)";
const SEASON = '(winter|spring|summer|fall|autumn)';
/** `Spring Boot` is a framework, and a fall can be something a sensor detects. */
const NOT_A_SEASON = '(?![- ]?(?:boot|framework|mvc|detection|protection|prevention))';
const SEASON_TERM = new RegExp(`(?:\\b${YEAR}[\\s-]+)?\\b${SEASON}\\b${NOT_A_SEASON}(?:[\\s,-]*${YEAR}\\b(?!\\s*(?:hours|hrs)))?`, 'gi');

/** Month names with a capital: "may" is a verb more often than it is a month. */
const MONTH = '(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sept?(?:ember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\\b\\.?';
const MONTH_TERM = new RegExp(
  `(?:\\b20(\\d\\d)\\s+)?\\b${MONTH}(?:\\s*\\/\\s*${MONTH})?(?:\\s*,?\\s*${YEAR}\\b)?(?:\\s*(?:-|–|—|to|through)\\s*${MONTH}(?:\\s*,?\\s*${YEAR}\\b)?)?`,
  'g',
);

const yearOf = (digits) => (digits ? 2000 + Number(digits) : null);
const monthOf = (name) => (name ? MONTHS.indexOf(name.slice(0, 3)) : null);

/** Every year a title names in full. */
const yearsIn = (title) => [...new Set([...title.matchAll(/\b(20[2-3]\d)\b/g)].map((match) => Number(match[1])))];

/**
 * The seasons a title names, each `{ season, year }`. A year can stand anywhere
 * in the title — `Winter Internship - Canada 2027` — so the only year in it
 * dates a season that carries none.
 */
function seasonsOf(title) {
  const found = [];
  for (const match of title.matchAll(SEASON_TERM)) {
    const word = match[2].toLowerCase();
    const season = word === 'autumn' ? 'Fall' : SEASONS.find((name) => name.toLowerCase() === word);
    const year = yearOf(match[3] ?? match[1]);
    if (!found.some((term) => term.season === season && (term.year === year || year === null))) found.push({ season, year });
  }
  const years = yearsIn(title);
  if (years.length === 1 && found.every((term) => term.year === null)) for (const term of found) term.year = years[0];
  return found;
}

/** The months a title names, `{ from, to, year }` with `to` null for a start month alone. */
function monthsOf(title) {
  for (const match of title.matchAll(MONTH_TERM)) {
    const year = yearOf(match[6] ?? match[4] ?? match[1]);
    const to = monthOf(match[5]);
    // One month and nothing else is a date only beside a year or the word "start".
    if (to === null && year === null && !/^\W*start/i.test(title.slice(match.index + match[0].length))) continue;
    return { from: monthOf(match[2]), to, year };
  }
  return null;
}

/** True when the months cover July, or are a summer start on their own. */
function isSummer({ from, to }) {
  if (to === null) return from >= 4 && from <= 6;
  return from <= to ? from <= 6 && to >= 6 : from <= 6 || to >= 6;
}

/** The term as the off-season page prints it, or '' when the title names none. */
export function termLabel(title) {
  const text = String(title ?? '');
  const seasons = seasonsOf(text);
  if (seasons.length) {
    const years = new Set(seasons.map((term) => term.year).filter(Boolean));
    if (years.size <= 1) return [seasons.map((term) => term.season).join(' / '), ...years].join(' ');
    return seasons.map((term) => [term.season, term.year].filter(Boolean).join(' ')).join(' / ');
  }
  const months = monthsOf(text);
  if (!months) return '';
  return [months.to === null ? MONTHS[months.from] : `${MONTHS[months.from]}–${MONTHS[months.to]}`, months.year].filter(Boolean).join(' ');
}

/** True when the title names a term and no part of it is the summer. */
export function isOffSeason(title) {
  const text = String(title ?? '');
  if (/\boff[- ](?:cycle|season)\b/i.test(text)) return true;
  const seasons = seasonsOf(text);
  if (seasons.length) return !seasons.some((term) => term.season === 'Summer');
  const months = monthsOf(text);
  return months !== null && !isSummer(months);
}

/**
 * The month each season is surely over by, 0-based from January of its year.
 * "Winter 2027" is January to April at one employer and December to March at
 * the next, so it gets the later end.
 */
const LAST_MONTH = { Winter: 14, Spring: 5, Summer: 8, Fall: 11 };

/**
 * True when every term and year the title names has ended: "Fall 2026" in
 * January 2027. An employer leaves such a posting up after the term it was for,
 * and nobody can start it any more.
 */
export function isOver(title, now) {
  const text = String(title ?? '');
  const today = new Date(now);
  const ended = (year, month) => year * 12 + month < today.getUTCFullYear() * 12 + today.getUTCMonth();
  const seasons = seasonsOf(text);
  const dated = seasons.filter((term) => term.year !== null);
  if (dated.length) return dated.every((term) => ended(term.year, LAST_MONTH[term.season]));
  const months = seasons.length ? null : monthsOf(text);
  if (months?.year) return ended(months.to !== null && months.to < months.from ? months.year + 1 : months.year, months.to ?? 11);
  const years = yearsIn(text);
  return years.length > 0 && years.every((year) => ended(year, 11));
}
