// What a role pays, as its posting states it: `$45–60/hr`, `$120K–150K/yr`.
//
// The API gives a range, a currency and a period, read from the posting's own
// pay field or from its text. A figure read from text can be misread: real rows
// had an intern on $360–490 an hour, and "Required travel: 11 - 25%" as $11–25
// an hour. A wrong number in a pay column is worse than an empty cell, so a
// figure outside what a full-time job pays is not printed at all.

const SYMBOLS = { USD: '$', CAD: 'C$', AUD: 'A$', SGD: 'S$', GBP: '£', EUR: '€', INR: '₹' };
const SUFFIX = { year: 'yr', month: 'mo', week: 'wk', day: 'day', hour: 'hr' };

/** What each period can pay, in currencies worth about a dollar. */
const PLAUSIBLE = {
  hour: [7, 200],
  day: [40, 2_000],
  week: [150, 10_000],
  month: [300, 50_000],
  year: [10_000, 750_000],
};
const DOLLAR_SIZED = new Set(['USD', 'CAD', 'AUD', 'NZD', 'SGD', 'GBP', 'EUR', 'CHF']);

/** The floor in the US and Canada, where a lower figure is the wrong number or the wrong period. */
const NORTH_AMERICA = new Set(['United States', 'Canada']);
const NORTH_AMERICAN_FLOOR = { hour: 12, day: 90, week: 450, month: 2_000, year: 25_000 };

/** A band whose top is further than this from its floor is two unrelated numbers. */
const WIDEST = 4;

/** The row's pay when it can be printed, else null. */
export function payOf(job) {
  const pay = job.pay;
  if (!pay || !SUFFIX[pay.period] || !/^[A-Z]{3}$/.test(pay.currency ?? '')) return null;
  const min = Number(pay.min);
  const max = pay.max === null || pay.max === undefined ? min : Number(pay.max);
  if (!(min > 0) || !(max >= min) || !Number.isFinite(max)) return null;
  if (max > min * WIDEST) return null;
  if (DOLLAR_SIZED.has(pay.currency)) {
    const [low, high] = PLAUSIBLE[pay.period];
    const floor = (job.countries ?? []).some((name) => NORTH_AMERICA.has(name)) ? NORTH_AMERICAN_FLOOR[pay.period] : low;
    if (min < floor || max > high) return null;
  }
  return { min, max, currency: pay.currency, period: pay.period };
}

/** `95K`, `127.5K`, `6,372`, `22.50`. */
function figure(value) {
  if (value >= 10_000) return `${(Math.round(value / 100) / 10).toLocaleString('en-US')}K`;
  const digits = Number.isInteger(value) ? 0 : 2;
  return value.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/** The Pay cell, or '' when the posting states nothing printable. */
export function payLabel(job) {
  const pay = payOf(job);
  if (!pay) return '';
  // One symbol for the range: a second `$` in a cell is how GitHub starts math.
  const [from, to] = [figure(pay.min), figure(pay.max)];
  return `${SYMBOLS[pay.currency] ?? `${pay.currency} `}${from === to ? from : `${from}–${to}`}/${SUFFIX[pay.period]}`;
}
