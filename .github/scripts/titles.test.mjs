// What a title settles: the section a role is printed in, whether it is an
// entry-level job, and the term an internship runs in.

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { isEntryLevel } from './lib/levels.mjs';
import { SECTIONS, groupBySection, isCivil, sectionOf } from './lib/sections.mjs';
import { isOffSeason, isOver, termLabel } from './lib/terms.mjs';

const role = (title, family = 'Hardware & Engineering') => ({ title, family });

describe('the section of a role', () => {
  it('is the catalog’s field, where that field is narrow enough to read', () => {
    assert.equal(sectionOf(role('Software Engineer Intern', 'Software')), 'software');
    assert.equal(sectionOf(role('Data Scientist Intern', 'Data & AI')), 'data');
    assert.equal(sectionOf(role('Quantitative Trader Intern', 'Quantitative Finance')), 'quant');
    assert.equal(sectionOf(role('Product Design Intern', 'Product & Design')), 'product');
  });

  it('splits Hardware & Engineering by what the title says', () => {
    for (const [title, id] of [
      ['Electrical Engineering Intern', 'hardware'],
      ['Embedded Software Engineer Intern', 'hardware'],
      ['FPGA Design Engineer', 'hardware'],
      ['Robotics Engineer Intern', 'hardware'],
      ['Validation Engineer', 'hardware'],
      ['Mechanical Engineering Intern', 'mechanical'],
      ['Manufacturing Engineer I', 'mechanical'],
      ['Chemical Engineering Co-op', 'mechanical'],
      ['Machine Learning Engineer Intern', 'data'],
      ['Technical Product Manager', 'product'],
      ['Full-Stack Developer', 'software'],
    ]) {
      assert.equal(sectionOf(role(title)), id, title);
    }
  });

  it('is none for a field this list is not about', () => {
    assert.equal(sectionOf(role('Help Desk Technician', 'IT & Support')), null);
    assert.equal(sectionOf(role('Registered Nurse', 'Healthcare')), null);
    assert.equal(sectionOf(role('Something', null)), null);
    assert.deepEqual(groupBySection([role('Help Desk Technician', 'IT & Support')]), []);
  });

  it('is none for a civil or building role, unless the title is also a tech one', () => {
    assert.ok(isCivil(role('Civil Engineering Intern')));
    assert.ok(isCivil(role('Structural Engineer I')));
    assert.ok(isCivil(role('HVAC Design Engineer')));
    assert.equal(sectionOf(role('Transportation Engineer')), null);
    assert.ok(!isCivil(role('Construction Robotics Software Engineer')));
    assert.ok(!isCivil(role('Composites Structural Engineer')));
    // Only the engineering fields hold them: a data role at a rail operator is a data role.
    assert.equal(sectionOf(role('Traffic Data Scientist', 'Data & AI')), 'data');
  });

  it('comes in reading order, and an empty one is not printed', () => {
    const grouped = groupBySection([
      role('Mechanical Engineer'),
      role('Product Designer', 'Product & Design'),
      role('Software Engineer', 'Software'),
    ]);
    assert.deepEqual(grouped.map((section) => section.id), ['software', 'product', 'mechanical']);
    assert.equal(new Set(SECTIONS.map((section) => section.id)).size, SECTIONS.length);
  });
});

describe('an entry-level job', () => {
  const entry = (title, minYears = null) => isEntryLevel({ title, minYears });

  it('is not an internship or a student job, in any of the catalog’s languages', () => {
    for (const title of [
      'Software Engineering Intern',
      'Software Engineer Fullstack - Stage Lyon',
      'Alternance - Développeur Web',
      'Werkstudent (w/m/d) - Frontend Development',
      'Working Student Software Engineering',
      'Duales Studium Informatik',
    ]) {
      assert.ok(!entry(title), title);
    }
    assert.ok(entry('Software Engineer, Early-Stage Startup'));
  });

  it('is not part-time work, unless it is offered full time as well', () => {
    assert.ok(!entry('Part-time Data Engineer Consultant'));
    assert.ok(!entry('Junior Developer (Part Time)'));
    assert.ok(entry('Junior Developer (Full-time or Part-time)'));
  });

  it('is not a second-level title or a posting that asks for years', () => {
    assert.ok(!entry('Software Engineer II'));
    assert.ok(!entry('Research Scientist 3'));
    assert.ok(!entry('Senior Data Engineer'));
    assert.ok(!entry('Founding Engineer'));
    assert.ok(!entry('Software Engineer', 3));
    assert.ok(entry('Software Engineer', 1));
    assert.ok(entry('Software Engineer'));
  });

  it('is one when the title says graduate, whatever else it says', () => {
    assert.ok(entry('Software Engineer II, New Grad'));
    assert.ok(entry('Hardware Engineer III (Full Time)'));
    assert.ok(entry('Graduate Software Engineer 2027', 2));
    assert.ok(entry('Associate Data Engineer', 2));
  });

  it('is one when the posting asks for no experience', () => {
    assert.ok(entry('Systems Engineer II', 0));
  });

  it('does not read a contract length as a level', () => {
    assert.ok(entry('Software Developer 2-year contract'));
  });
});

describe('the term of an internship', () => {
  it('is printed one way, however the title wrote it', () => {
    for (const [title, term] of [
      ['Software Engineering Co-op (Fall/Spring 2027)', 'Fall / Spring 2027'],
      ["Robotics Engineering Intern - Winter '27 - January Start", 'Winter 2027'],
      ['2027 Spring Co-Op, Mechanical Engineering', 'Spring 2027'],
      ['Gameplay Engineer Intern [Spring 2027]', 'Spring 2027'],
      ['Winter Internship - Canada 2027', 'Winter 2027'],
      ['Winter Co-op 2027 - Software Engineering', 'Winter 2027'],
      ['Software Engineer Intern, Autumn 2027', 'Fall 2027'],
      ['Fall Co-op, Mechanical Engineering - Fall 2027', 'Fall 2027'],
      ['Engineering Intern (Jan 2027)', 'Jan 2027'],
      ['Engineering Intern (Jan/July 2027)', 'Jan / Jul 2027'],
      ['Mechanical Lab Engineering Intern (May/June - December 2027)', 'May–Dec 2027'],
      ['Software Engineer Internship - Full-time (Jan - June 2027)', 'Jan–Jun 2027'],
      ['Risk AI Services Off-Cycle Internship (Jul - Dec 27)', 'Jul–Dec'],
      ['Software Engineer Intern, Summer 2027', 'Summer 2027'],
      ['Software Engineer Intern', ''],
      ['Spring Boot Developer Intern', ''],
      ['Software Engineer Intern - you may start any time', ''],
    ]) {
      assert.equal(termLabel(title), term, title);
    }
  });

  it('sends winter, spring and fall to the off-season page, and nothing it is unsure of', () => {
    for (const title of ['Co-Op, Spring 2027', 'Intern (Fall 2027)', 'Off-Cycle Internship', 'Intern (January - April 2027)']) {
      assert.ok(isOffSeason(title), title);
    }
    for (const title of [
      'Software Engineer Intern',
      'Software Engineer Intern, Summer 2027',
      'Co-op (Spring/Summer 2027)',
      'June 2027 Co-Op Software Engineer',
      'Engineering Intern (Jan/July 2027)',
      'Engineering Intern (January - August 2027)',
      'Fall Detection Algorithms Intern',
    ]) {
      assert.ok(!isOffSeason(title), title);
    }
  });

  it('is over once every date in the title is behind us', () => {
    const january = Date.parse('2027-01-02T00:00:00Z');
    assert.ok(isOver('Engineering Intern - Fall 2026', january));
    assert.ok(isOver('Systems Engineer Co-Op 2026', january));
    assert.ok(!isOver('Engineering Intern - Fall 2026', Date.parse('2026-12-22T00:00:00Z')));
    assert.ok(!isOver('Engineering Intern - Fall 2026 / Spring 2027', january));
    assert.ok(!isOver('Software Engineer Intern', january));
    // Winter 2027 is January to April at one employer and December to March at the next.
    assert.ok(!isOver('Intern - Winter 2027', Date.parse('2027-12-20T00:00:00Z')));
    // One year for two seasons is the year of both, so the fall is still ahead.
    assert.ok(!isOver('Co-op (Fall/Spring 2027)', Date.parse('2027-07-01T00:00:00Z')));
  });

  it('ends in the year its months say, or in the next one when they run past December', () => {
    for (const title of ['Intern (Nov 2026 - Feb 2027)', 'Intern (Nov - Feb 2027)', 'Intern (Nov 2026 - Feb)']) {
      assert.ok(!isOver(title, Date.parse('2027-02-20T00:00:00Z')), title);
      assert.ok(isOver(title, Date.parse('2027-03-01T00:00:00Z')), title);
    }
  });
});
