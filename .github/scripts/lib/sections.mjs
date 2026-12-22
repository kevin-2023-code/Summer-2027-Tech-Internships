// Which section of the page a role belongs in, and which roles have no section.
//
// The catalog files every role under one field, and five of its fields are what
// this list is for. One of the five is too wide to read: "Hardware &
// Engineering" holds a chip-design role, a factory-floor role and a highway
// role, and it was the longest section of both lists. So that field is split
// here by what the TITLE says:
//
//   * a title with an electronics, embedded, robotics or test word is
//     **Hardware & Electrical Engineering**;
//   * a plain software, AI or product title goes to the section somebody
//     looking for it will open;
//   * a civil or building role is not a tech role and is left out;
//   * what remains is **Mechanical, Manufacturing & Other Engineering**.
//
// Titles only, and only words that settle it: a role this file cannot place
// stays in the last section rather than being guessed into another.

/**
 * The sections, in reading order. `family` is the catalog's field; `hardware`
 * and `mechanical` are the two halves of its "Hardware & Engineering".
 */
export const SECTIONS = [
  { id: 'software', emoji: '💻', title: 'Software Engineering' },
  { id: 'data', emoji: '🤖', title: 'Data Science, AI & Machine Learning' },
  { id: 'quant', emoji: '📈', title: 'Quantitative Finance' },
  { id: 'hardware', emoji: '🔧', title: 'Hardware & Electrical Engineering' },
  { id: 'product', emoji: '📱', title: 'Product & Design' },
  { id: 'mechanical', emoji: '🏭', title: 'Mechanical, Manufacturing & Other Engineering' },
];

/**
 * The catalog's fields that have a section. The sixth technical one, `IT &
 * Support` (help desks, desktop support, systems administration), deliberately
 * has none: it is a different job search from the one this list is for.
 */
const SECTION_OF_FAMILY = {
  Software: 'software',
  'Data & AI': 'data',
  'Quantitative Finance': 'quant',
  'Hardware & Engineering': 'mechanical',
  'Product & Design': 'product',
};

/** Words that make an engineering title an electronics, embedded, robotics or test one. */
const HARDWARE = new RegExp(
  '\\b(?:hardware|hw|electrical|electronics?|opto-?electronics?|electro-?\\w+|embedded|firmware|fpga|asics?|soc|rtl|vlsi|verilog|silicon|circuits?|analog|' +
    'mixed[- ]signal|rf|rfic|radio|modem|microwave|antennas?|pcba?|semiconductors?|wafer|lithography|photonics?|optic(?:s|al)|lasers?|lidar|radar|' +
    'sensors?|signal|power (?:electronics|systems?|integrity|engineer\\w*|conversion)|robot\\w*|mechatronics?|avionics|gnc|gn&c|guidance|navigation|' +
    '(?:ic|digital|physical) design|layout|harness|microprocessors?|ssd|servers?|racks?|magnetics|in-memory|' +
    'controls?|autonom\\w+|automation|plc|instrumentation|verification|validation|(?:hardware|system|product|flight|integration)s? test|test equipment|' +
    'test(?:ing)? engineer\\w*|batter(?:y|ies)|aerospace|spacecraft|satellites?|payload|propulsion|wireless|telecom\\w*|chip|cpu|gpu|dft|dsp|emc|emi|hil)\\b',
  'i',
);

/** Words that make a title a software one, unless a hardware word is beside them. */
const SOFTWARE =
  /\b(?:software|full[- ]?stack|front[- ]?end|back[- ]?end|web|mobile|ios|android|devops|sre|site reliability|cloud|cyber ?security|programmer|sde|swe|developer)\b/i;

/** The other two fields a title in "Hardware & Engineering" can plainly belong to. */
const DATA =
  /\b(?:ai|artificial intelligence|machine learning|ml|deep learning|llms?|computer vision|data (?:scien\w+|analy\w+|engineer\w*))\b/i;
const PRODUCT = /\bproduct (?:manager|management|owner)\b/i;

/** Civil and building engineering: roads, water, structures, sites. */
const CIVIL = new RegExp(
  '\\b(?:civil|concrete|geotech\\w*|geolog\\w+|geoscien\\w+|geomatics|geospatial engineer\\w*|roadway|highways?|bridges?|pavement|tunnel\\w*|dams?|' +
    'land development|site development|storm ?water|waste ?water|drainage|hydrolog\\w+|hydraulic (?:model\\w*|structures?)|water (?:resources?|engineer\\w*|consultant|treatment|wastewater)|' +
    'municipal|traffic|transit|rail(?:way|road)?|track engineer|transportation (?:engineer\\w*|design\\w*|planning|intern)|mep|hvac|plumbing|fire (?:protection|safety|engineer\\w*|suppression)|' +
    'structural (?:engineer\\w*|design\\w*|intern)|structures? engineer\\w*|architectural|(?:graduate|junior|project) architect|detailing|landscape|survey(?:or|ing)?|construction|bim|' +
    'building (?:services?|systems?|technolog\\w+|science|structures?|enclosures?|performance)|mining|mines?|environmental engineer\\w*|ground engineering|' +
    'lighting design\\w*|interiors? design\\w*|quantity surveyor|estimat(?:or|ing)|facilit(?:y|ies) design)\\b',
  'i',
);

/** Words that keep a title on the list whatever civil word it also carries. */
const TECH =
  /\b(?:software|firmware|embedded|robot\w*|autonom\w+|machine learning|ai|ml|data(?! cent)|developer|programmer|full[- ]?stack|back[- ]?end|front[- ]?end|cloud|spacecraft|aircraft|aerospace|satellites?|composites?|product manager|semiconductors?|asic|fpga|electronics?)\b/i;

/** True for a civil or building role, which no section of a tech list is for. */
export function isCivil(job) {
  const title = String(job.title ?? '');
  return (job.family === 'Hardware & Engineering' || job.family === 'Software') && CIVIL.test(title) && !TECH.test(title);
}

/** The id of the section a role is printed in, or null when the list has none for it. */
export function sectionOf(job) {
  const section = SECTION_OF_FAMILY[job.family] ?? null;
  if (section === null || isCivil(job)) return null;
  if (section !== 'mechanical') return section;
  const title = String(job.title ?? '');
  if (HARDWARE.test(title)) return 'hardware';
  if (DATA.test(title)) return 'data';
  if (PRODUCT.test(title)) return 'product';
  return SOFTWARE.test(title) ? 'software' : 'mechanical';
}

/** Rows grouped into {@link SECTIONS} order, without the empty sections. */
export function groupBySection(jobs) {
  const buckets = new Map(SECTIONS.map((section) => [section.id, { ...section, jobs: [] }]));
  for (const job of jobs) buckets.get(sectionOf(job))?.jobs.push(job);
  return [...buckets.values()].filter((bucket) => bucket.jobs.length > 0);
}
