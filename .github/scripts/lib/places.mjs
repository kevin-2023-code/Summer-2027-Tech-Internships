// One place, one spelling: `Austin, TX`, `Toronto, ON, Canada`, `London, UK`.
//
// A posting names its office however its applicant-tracking system exports it,
// and no two export it alike. All of these are real rows:
//
//   Folsom, CALIFORNIA, United States        US, Oregon, Hillsboro
//   1080 W Entrance Drive, Auburn Hills, MI, 48326, US
//   US-MA-Waltham (1037)                     Los Angeles - HQ
//   London, England, E20 1EQ, United Kingdom
//
// Printed as they came, the column is the widest on the page, one city sits
// under four spellings, and a reader who searches the page for ", CA" misses
// half of California. So every string is read into a city, a region and a
// country, and printed one way.
//
// The rule it holds: **it only rewrites what it recognises.** A state or a
// country is moved, shortened or dropped when it is one this file knows, or one
// the catalog resolved for the row; anything else is printed as the posting
// wrote it. A place is never guessed: a city with no state stays without one.

/** US states and territories, by postal code. */
const US_STATES = {
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado',
  CT: 'Connecticut', DE: 'Delaware', DC: 'District of Columbia', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii',
  ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana',
  ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi',
  MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey',
  NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma',
  OR: 'Oregon', PA: 'Pennsylvania', PR: 'Puerto Rico', RI: 'Rhode Island', SC: 'South Carolina',
  SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia',
  WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming',
};

const CANADIAN_PROVINCES = {
  AB: 'Alberta', BC: 'British Columbia', MB: 'Manitoba', NB: 'New Brunswick', NL: 'Newfoundland and Labrador',
  NS: 'Nova Scotia', NT: 'Northwest Territories', NU: 'Nunavut', ON: 'Ontario', PE: 'Prince Edward Island',
  QC: 'Quebec', SK: 'Saskatchewan', YT: 'Yukon',
};

/** Lowercase, without accents: `Québec` and `QUEBEC` are one word. */
const fold = (value) =>
  String(value ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .trim();

const byName = (table) => new Map(Object.entries(table).map(([code, name]) => [fold(name), code]));
const STATE_BY_NAME = byName(US_STATES).set('washington dc', 'DC').set('washington d.c.', 'DC').set('d.c.', 'DC');
const PROVINCE_BY_NAME = byName(CANADIAN_PROVINCES);

/**
 * The spellings of a country that are worth unifying, and what each prints as.
 *
 * Only the ones the rows really carry. A country that is not here is printed as
 * the posting spelled it, which is how `Bulgaria` needs no entry.
 */
const COUNTRY_NAMES = new Map(
  Object.entries({
    'us': 'US', 'usa': 'US', 'u.s.': 'US', 'u.s.a.': 'US', 'united states': 'US', 'united states of america': 'US',
    'canada': 'Canada', 'can': 'Canada',
    'uk': 'UK', 'u.k.': 'UK', 'gb': 'UK', 'united kingdom': 'UK', 'great britain': 'UK',
    'england': 'UK', 'scotland': 'UK', 'wales': 'UK', 'northern ireland': 'UK',
    'uae': 'UAE', 'united arab emirates': 'UAE',
    'deutschland': 'Germany', 'osterreich': 'Austria', 'schweiz': 'Switzerland', 'suisse': 'Switzerland',
    'espana': 'Spain', 'italia': 'Italy', 'polska': 'Poland', 'brasil': 'Brazil',
    '日本': 'Japan', 'ישראל': 'Israel',
    'singapore': 'Singapore', 'hong kong': 'Hong Kong', 'hong kong sar': 'Hong Kong',
    "people's republic of china": 'China', 'slovakia (slovak republic)': 'Slovakia',
    'republic of korea': 'South Korea', 'korea': 'South Korea',
  }),
);

/** What a country prints as, or null when this file does not know the spelling. */
const countryName = (value) => COUNTRY_NAMES.get(fold(value)) ?? null;

/** Countries that are also the city: naming one of these names the office. */
const CITY_STATES = new Set(['Singapore', 'Hong Kong']);

/** Cities the rows carry under two names. The catalog's own list uses the English one. */
const ENGLISH_NAMES = new Map(
  Object.entries({
    munchen: 'Munich', koln: 'Cologne', nurnberg: 'Nuremberg', wien: 'Vienna', zurich: 'Zurich', geneve: 'Geneva',
    warszawa: 'Warsaw', lisboa: 'Lisbon', milano: 'Milan', roma: 'Rome', praha: 'Prague', københavn: 'Copenhagen',
    bruxelles: 'Brussels', krakow: 'Kraków', montreal: 'Montreal', 'ciudad de mexico': 'Mexico City',
  }),
);

/** City names that arrive as an abbreviation, in the United States only. */
const US_CITY_ALIASES = new Map(
  Object.entries({ la: 'Los Angeles, CA', nyc: 'New York, NY', 'new york city': 'New York, NY', sf: 'San Francisco, CA' }),
);

/** Words that say how the office is attended or what it is, never where it is. */
const NOISE = [
  [/^(?:hybrid|on-?site|in-?office)\s*(?:[-–:]|in\b)\s*/i, ''], // "Hybrid - San Mateo", "Onsite in Bangalore"
  [/^(?:hybrid|on-?site)\s*\(([^)]+)\)$/i, '$1'], //                "Hybrid (Silver Spring, MD)"
  [/\s*[-–,]\s*(?:HQ|headquarters|hybrid)$/i, ''], //               "Los Angeles - HQ"
  [/\s*\((?:HQ|on-?site|hybrid)\)$/i, ''], //                       "Florence (on-site)"
  [/\s+(?:HQ|based|offices?|preferred)$/i, ''], //                  "Munich HQ", "Bangkok based"
  [/\s*\([A-Z0-9][A-Z0-9\s-]{3,}\)$/, ''], //                       "Mountain View (US-MTV-EMF680)"
  [/\s-\s[A-Z]{1,3}\d+$/, ''], //                                   "San Francisco - SF9"
  [/\bunited states\s*\/\s*us$/i, 'US'], //                         "Houston, United States / US"
  [/\bkorea, republic of$/i, 'South Korea'],
];

/** The shapes that put the parts in another order, each rewritten to city-first. */
const REORDER = [
  [/^USA?-([A-Z]{2})-(.+)$/, '$2, $1, US'], //                      "US-MA-Waltham"
  [/^([A-Z]{2})-(\p{Lu}[^,]+), (?:USA?|United States(?: of America)?)$/u, '$2, $1, US'], // "TX-Dallas, United States"
  [/^(.+?) US-([A-Z]{2})\b/, '$1, $2'], //                          "Arden Hills US-MN, United States"
  [/^[A-Z]{2}-(\p{Lu}\p{Ll}+)-.+$/u, '$1'], //                      "CH-Zurich-Observe"
  [/^[A-Z]{2} - (.+,.+)$/, '$1'], //                                "IN - Bangalore, India"
  [/^(UK|US|USA) - (.+)$/, '$2, $1'], //                            "UK - London, Battersea Power Station"
  [/^United States of America (\p{Lu}.+)$/u, '$1, US'],
  [/^(.+,\s*[^,]+?)\s+(?:USA|United States(?: of America)?)$/, '$1, US'], // "Cambridge, MA USA"
];

/** A postal code on its own: US, UK or Canadian, or any bare number. */
const POSTAL = /^(?:\d{3,6}(?:-\d{4})?|[A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2}|[A-Z]\d[A-Z] ?\d[A-Z]\d)$/i;

/** Several cities in one string, which has no single country to add. */
const SEVERAL = /\s(?:or|and|&)\s|\/|\s[-–]\s/i;

const SMALL_WORDS = new Set(['of', 'and', 'the', 'de', 'la', 'del', 'am', 'an', 'der', 'upon', 'on', 'sur', 'do', 'da']);

/** `KING OF PRUSSIA` and `los angeles` with the casing a reader expects. */
function recase(part) {
  const letters = part.replace(/[^\p{L}]/gu, '');
  const shouted = letters.length > 3 && letters === letters.toUpperCase() && letters !== letters.toLowerCase();
  const whispered = letters.length > 3 && /^[a-z]/.test(part) && letters === letters.toLowerCase();
  if (!shouted && !whispered) return part;
  return part
    .toLowerCase()
    .replace(/\p{L}[\p{L}\p{M}'’]*/gu, (word, at) =>
      at > 0 && SMALL_WORDS.has(word) ? word : word.slice(0, 1).toUpperCase() + word.slice(1),
    );
}

/** The state a part names, by its code or in full. A code has to be uppercase: `or` and `in` are words. */
function stateOf(part) {
  const bare = part.replace(/\s+\d{5}(?:-\d{4})?$/, '').replace(/^USA?-/, ''); // "CA 94105", "USA-CT"
  return bare in US_STATES ? bare : (STATE_BY_NAME.get(fold(bare)) ?? null);
}

const provinceOf = (part) => (part in CANADIAN_PROVINCES ? part : (PROVINCE_BY_NAME.get(fold(part)) ?? null));

/** The countries the catalog resolved for a row. `Other` is its "somewhere we don't list". */
export function namedCountries(job) {
  return (job.countries ?? []).filter((country) => country && country !== 'Other');
}

/**
 * One string read as a place: what to print, and what to compare it by.
 *
 * `key` leaves the country out, so `Toronto` and `Toronto, ON, Canada` can be
 * seen to be one place; `country` is kept beside it, so London in Ontario and
 * London in the UK are not. A string that names a country or a state and no
 * city is `whole`. Null when it names no place at all.
 *
 * `only` is the row's country where it can be added safely: the row states one
 * country and one office. With two offices it may belong to the other one, and
 * `Paris, France` beside a bare `Lisboa` would print a city in the wrong country.
 */
function readPlace(raw, countries, only) {
  let text = String(raw ?? '')
    .replace(/[\u200B-\u200F\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  for (const [pattern, to] of NOISE) text = text.replace(pattern, to).trim();
  if (!text || /^(?:n\/?a|tbd|none|unknown|[A-Z]{1,3}\d+)$/i.test(text)) return null;
  if (/\bremote\b/i.test(text)) return readRemote(text, countries);

  if (text.includes('>')) text = text.split('>').reverse().join(', '); // "US > Arizona > Phoenix"
  if (!text.includes(',') && /\s-\s/.test(text) && countryName(text.split(/\s-\s/).at(-1)) === 'US') {
    text = text.replace(/\s-\s/g, ', '); // "Huntsville - Alabama - United States of America"
  }
  for (const [pattern, to] of REORDER) text = text.replace(pattern, to);

  const inUs = countries.includes('United States');
  const inCanada = countries.includes('Canada');
  const rowCountry = (part) => countryName(part) ?? countries.find((name) => fold(name) === fold(part)) ?? null;

  const parts = text
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part && !POSTAL.test(part));
  if (!parts.length) return null;
  if (parts.length > 2 && fold(parts[0]) === fold(parts.at(-1)) && stateOf(parts.at(-2))) parts.pop(); // "Olathe, KS, Olathe"
  if (parts.length > 1) {
    const named = parts.map(rowCountry);
    if (named.every(Boolean) && new Set(named).size > 1) {
      return { label: named.join(', '), key: fold(text), country: null }; // "Hong Kong, Singapore, Japan"
    }
    // "US, Oregon, Hillsboro", "India, Bangalore"
    if (named[0] && !CITY_STATES.has(named[0]) && !named.at(-1)) parts.reverse();
  }

  // The country, taken off the end, where it may be written twice. `CA` is
  // Canada only behind a city and a province: "Ontario, CA" is in California.
  let country = null;
  while (parts.length) {
    const last = parts.at(-1);
    const found = rowCountry(last) ?? (last === 'CA' && parts.length > 2 && provinceOf(parts.at(-2)) ? 'Canada' : null);
    if (!found || (country && found !== country)) break;
    if (parts.length === 1 && !country && inUs && stateOf(last)) break; // "Georgia" in a US row
    country = found;
    parts.pop();
  }
  if (!parts.length) return wholeCountry(country);

  // The United States and Canada: the part before the state is the city, so a
  // street address in front of it falls away by itself.
  const byRegion = (codeOf, names, suffix) => {
    const at = (city, code) => ({ label: `${city}, ${code}${suffix}`, key: `${fold(city)} ${fold(code)}`, region: code });
    const code = codeOf(parts.at(-1));
    if (code) {
      const before = parts.slice(0, -1);
      while (before.length > 1 && codeOf(before.at(-1)) === code) before.pop(); // "Washington, DC, Washington DC"
      if (!before.length) return { label: names[code] + suffix, key: fold(names[code]), region: code, whole: true };
      return at(/^new york city$/i.test(before.at(-1)) ? 'New York' : recase(before.at(-1)), code);
    }
    const joined = /^(.+?)\s+([A-Z]{2})$/.exec(parts.at(-1)); // "Belleville IL"
    return joined && joined[2] in names ? at(recase(joined[1]), joined[2]) : null;
  };
  // A row the catalog found no country for can still say `Austin, TX`. A bare
  // `LA` in one is Los Angeles or Louisiana, so it stays as it is.
  const unresolved = country === null && !countries.length && parts.length > 1;
  if (country === 'US' || (country === null && (inUs || unresolved))) {
    const alias = parts.length === 1 && !unresolved ? US_CITY_ALIASES.get(fold(parts[0])) : null;
    if (alias) return { label: alias, key: fold(alias.replace(',', '')), country: 'US', region: alias.slice(-2) };
    const found = byRegion(stateOf, US_STATES, '');
    if (found) return { ...found, country: 'US' };
  }
  // `Toronto, Ontario` says Canada whatever the catalog resolved.
  const inProvince = parts.length > 1 && PROVINCE_BY_NAME.has(fold(parts.at(-1)));
  if (country === 'Canada' || (country === null && (inCanada || unresolved || inProvince))) {
    const found = byRegion(provinceOf, CANADIAN_PROVINCES, ', Canada');
    if (found) return { ...found, country: 'Canada' };
  }
  if (country === 'US' || (country === null && inUs && countries.length === 1)) {
    const label = parts.map(recase).join(', ');
    return { label, key: fold(label), country: 'US' };
  }

  // Everywhere else: the city and the country, without the region between them.
  while (parts.length > 1 && /^\d+\S*\s/.test(parts[0])) parts.shift(); // a street before the city
  const postalCity = /^\d{4,5} (\p{Lu}\p{Ll}.*)$/u.exec(parts.at(-1)); // "93055 Regensburg"
  if (postalCity) parts.splice(0, parts.length, postalCity[1]);
  if (country === null && parts.length === 2) {
    // "Amsterdam, Rotterdam", "Toulouse, Occitanie": nothing here says which.
    return { label: parts.map(recase).join(', '), key: fold(parts.join(' ')), country: null };
  }
  // "Reykjavík, Capital Region, Iceland": the last of three parts is the country.
  if (country === null && parts.length > 2) country = only ?? parts.pop();
  const city = ENGLISH_NAMES.get(fold(parts[0])) ?? recase(parts[0]);
  if (country === null && only && !SEVERAL.test(city)) country = only;
  if (country === null) return { label: city, key: fold(city), country };
  // "Singapore MBC, Singapore" is Singapore.
  if (CITY_STATES.has(country) && `${fold(city)} `.startsWith(`${fold(country)} `)) return wholeCountry(country);
  return { label: `${city}, ${country}`, key: fold(city), country };
}

/** A string that names a country and no city. */
function wholeCountry(country) {
  if (CITY_STATES.has(country)) return { label: country, key: fold(country), country };
  return { label: country === 'US' ? 'United States' : country, key: '', country, whole: true };
}

/** `Remote`, with the place it is remote in when the posting says one: `Remote - India`, `USA (Remote)`. */
function readRemote(text, countries) {
  const rest = text
    .replace(/^\W*remote(?:-friendly|-first)?\b|\bremote(?:-friendly|-first)?\W*$/i, '')
    .replace(/^[\s,()–-]+|[\s,()–-]+$/g, '')
    .replace(/^in\s+/i, '');
  if (/\bremote\b/i.test(rest)) return { label: rest === text ? text : rest, key: fold(text), country: null };
  const where = rest ? readPlace(rest, countries, null) : null;
  return remoteIn(where ? [where.country === 'US' && where.whole && !where.region ? 'US' : where.label] : [], where?.country ?? null);
}

function remoteIn(places, country = null) {
  return { label: places.length ? `Remote (${places.join(', ')})` : 'Remote', key: 'remote', country, remote: true };
}

/** What a role that is remote prints: the countries it is remote in, up to `limit` of them. */
export function remoteLabel(job, limit) {
  const countries = namedCountries(job).map((name) => countryName(name) ?? name);
  const more = countries.length - limit;
  return remoteIn(more > 0 ? [...countries.slice(0, limit), `+${more}`] : countries).label;
}

/** One export can hold several offices in one string. */
function splitOffices(raw) {
  return String(raw ?? '')
    .split(/\s*[•;|\n]\s*/)
    .flatMap((part) => (/, [A-Z]{2}\s*&\s*\p{Lu}.*, [A-Z]{2}$/u.test(part) ? part.split(/\s*&\s*/) : [part]));
}

/**
 * Every place a row is open in, each once, in the order the posting lists them.
 *
 * "Once" has to mean more than "a different string": one real row carries the
 * same office as `Mountain View, CA, USA`, `Mountain View (US-MTV-EMF680)` and
 * `Mountain View, CA, United States`. Two readings are one place when one key
 * is the start of the other and their countries do not disagree, and the more
 * specific one is printed. A country or a state on its own is dropped once the
 * row names a city in it, and the countries stand alone when it names nothing.
 */
export function placesOf(job) {
  const countries = namedCountries(job);
  const isCountry = (text) => countryName(text) || countries.some((name) => fold(name) === fold(text));
  const offices = new Set(
    (job.locations?.length ? job.locations : (job.cities ?? []))
      .flatMap(splitOffices)
      .filter((text) => !isCountry(text) && !/\bremote\b/i.test(text))
      .map(fold),
  );
  const only = countries.length === 1 && offices.size <= 1 ? (countryName(countries[0]) ?? countries[0]) : null;

  const kept = [];
  for (const raw of [...(job.cities ?? []), ...(job.locations ?? [])].flatMap(splitOffices)) {
    const place = readPlace(raw, countries, only);
    if (!place) continue;
    const same = kept.findIndex((other) =>
      place.whole || other.whole
        ? place.label === other.label
        : (!place.country || !other.country || place.country === other.country) &&
          (`${other.key} `.startsWith(`${place.key} `) || `${place.key} `.startsWith(`${other.key} `)),
    );
    if (same === -1) kept.push(place);
    else if (!place.whole && (place.key.length > kept[same].key.length || (!kept[same].country && place.country))) kept[same] = place;
  }

  if (!kept.length) return countries.map((name) => wholeCountry(countryName(name) ?? name).label);

  // "United States; Remote" is one fact, not two.
  const wholes = kept.filter((place) => place.whole && !place.region);
  const cities = kept
    .filter((place) => !place.whole)
    .map((place) =>
      place.label === 'Remote' && wholes.length === 1 ? remoteIn([wholes[0].country], wholes[0].country) : place,
    );
  const covered = (whole) =>
    cities.some((place) =>
      place.country === null ? countries.length === 1 : place.country === whole.country && (!whole.region || place.region === whole.region),
    );
  return kept.flatMap((place) => {
    if (place.whole) return covered(place) ? [] : [place.label];
    return [cities[kept.filter((other) => !other.whole).indexOf(place)].label];
  });
}
