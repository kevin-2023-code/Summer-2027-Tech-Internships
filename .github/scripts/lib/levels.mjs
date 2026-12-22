// Whether a role on the new-grad list is an entry-level job.
//
// The catalog files a title with no level word in it as new-grad, so its
// new-grad set also holds a few internships under a foreign word ("Stage",
// "Werkstudent"), a few second-level titles ("Engineer II") and a few postings
// that ask for years of experience. Somebody about to graduate should not have
// to open those to find out.
//
// A title that says it is for graduates always stays: some employers hire new
// grads straight into level II. So does one ending in "(Full Time)", the way a
// campus team tells its graduate opening from the "(Intern)" one beside it.

/** An internship or a student job, in the languages the catalog holds. */
const STUDENT_JOB =
  /\b(?:intern(?:ship)?s?|co-?ops?|(?<!(?:early|late|growth|seed)[- ])stages?|stagiaires?|alternan(?:ce|te?)|working students?|werkstudent\w*|praktik(?:um|ant\w*)|duales studium|summer students?)\b/i;

/** Part-time work, unless the title offers full time as well. */
const PART_TIME = /^(?!.*\bfull\b).*\bpart[- ]?time\b/i;

const ENTRY_LEVEL =
  /\b(?:new[- ]?(?:college[- ])?grad\w*|graduates?|grads?|freshers?|entry|early[- ](?:career|professional)s?|junior|jr|associate|asc|assistant|trainee|apprentice\w*|rotation\w*|class of|university|campus|(?:accelerator|development|pathway) program\w*|20(?:26|27|28))\b|\(full[- ]time\)/i;

/** Level two and up: `Engineer II`, `Scientist 2`, `Level 3`. */
const HIGHER_LEVEL =
  /\b(?:engineer(?:ing)?|scientist|developer|analyst|designer|professional|architect|researcher|programmer|specialist|level|grade)\w*[\s,-]+(?:II|III|IV|[2-5])\b(?![-–/ ]*\d* ?(?:months?|years?|yrs?)\b)/i;

const EXPERIENCED = /\b(?:founding|experienced|senior|sr|staff engineer|principal)\b/i;

/** True when the row is an entry-level, full-time job. */
export function isEntryLevel(job) {
  const title = String(job.title ?? '');
  if (STUDENT_JOB.test(title) || PART_TIME.test(title)) return false;
  if (ENTRY_LEVEL.test(title)) return true;
  if (EXPERIENCED.test(title) || (job.minYears ?? 0) >= 2) return false;
  // A posting that asks for no experience is entry level whatever it is called.
  return job.minYears === 0 || !HIGHER_LEVEL.test(title);
}
