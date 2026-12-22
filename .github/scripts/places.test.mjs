// One place, one spelling. Every string below is one a real posting carried.

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { namedCountries, placesOf, remoteLabel } from './lib/places.mjs';

const US = ['United States'];
const CANADA = ['Canada'];

/** The places of a row that names `locations`, in the countries the catalog resolved. */
const places = (locations, countries = [], cities = []) => placesOf({ locations: [locations].flat(), cities, countries });

describe('one office', () => {
  it('prints an office in the United States as the city and its state', () => {
    for (const [raw, printed] of [
      ['Austin, TX', 'Austin, TX'],
      ['Folsom, CALIFORNIA, United States', 'Folsom, CA'],
      ['US, Oregon, Hillsboro', 'Hillsboro, OR'],
      ['1080 W Entrance Drive, Auburn Hills, MI, 48326, US', 'Auburn Hills, MI'],
      ['US-MA-Waltham (1037)', 'Waltham, MA'],
      ['TX-Dallas, United States of America', 'Dallas, TX'],
      ['Arden Hills US-MN, United States', 'Arden Hills, MN'],
      ['Huntsville - Alabama - United States of America', 'Huntsville, AL'],
      ['US > Arizona > Phoenix', 'Phoenix, AZ'],
      ['Olathe, KS, Olathe', 'Olathe, KS'],
      ['Washington, DC, Washington DC', 'Washington, DC'],
      ['KING OF PRUSSIA, PA', 'King of Prussia, PA'],
    ]) {
      assert.deepEqual(places(raw, US), [printed], raw);
    }
  });

  it('prints one in Canada with its province and the country', () => {
    assert.deepEqual(places('Toronto, Ontario, CA', CANADA), ['Toronto, ON, Canada']);
    assert.deepEqual(places('Montréal, Canada; Montreal, Québec, CA, H3B 2M9', CANADA), ['Montreal, QC, Canada']);
    // The province alone says Canada, whatever the catalog resolved.
    assert.deepEqual(places('Toronto, Ontario'), ['Toronto, ON, Canada']);
  });

  it('knows Ontario, California from Ontario, Canada', () => {
    assert.deepEqual(places('Ontario, CA', US), ['Ontario, CA']);
  });

  it('prints one anywhere else as the city and the country', () => {
    assert.deepEqual(places('London, England, E20 1EQ, United Kingdom', ['United Kingdom']), ['London, UK']);
    assert.deepEqual(places('India, Bangalore', ['India']), ['Bangalore, India']);
    assert.deepEqual(places('München', ['Germany']), ['Munich, Germany']);
    assert.deepEqual(places('Singapore, Singapore', ['Singapore']), ['Singapore']);
    // A country the catalog does not list is still the last of three parts.
    assert.deepEqual(places('Reykjavík, Capital Region, Iceland'), ['Reykjavík, Iceland']);
  });

  it('drops the words that say how the office is attended', () => {
    assert.deepEqual(places('Los Angeles - HQ', US), ['Los Angeles']);
    assert.deepEqual(places('Hybrid (Silver Spring, MD)', US), ['Silver Spring, MD']);
  });

  it('prints what it does not recognise as the posting wrote it', () => {
    assert.deepEqual(places('Springfield', US), ['Springfield']);
    assert.deepEqual(places('Amsterdam, Rotterdam'), ['Amsterdam, Rotterdam']);
    assert.deepEqual(places('I14'), []);
  });
});

describe('several', () => {
  it('takes one string apart when it holds several offices', () => {
    assert.deepEqual(places('San Francisco, CA • New York, NY', US), ['San Francisco, CA', 'New York, NY']);
    assert.deepEqual(places('Devens, MA & Somerville, MA', US), ['Devens, MA', 'Somerville, MA']);
  });

  it('prints one office once, in its fullest spelling', () => {
    assert.deepEqual(
      places(['Mountain View, CA, USA', 'Mountain View (US-MTV-EMF680)', 'Mountain View, CA, United States'], US),
      ['Mountain View, CA'],
    );
    assert.deepEqual(places(['Toronto', 'Toronto, ON, Canada'], CANADA), ['Toronto, ON, Canada']);
  });

  it('never lends one office the country of another', () => {
    assert.deepEqual(places(['Paris, France', 'Lisboa'], ['France']), ['Paris, France', 'Lisbon']);
    assert.deepEqual(places('Paris, France; Lisboa', ['France']), ['Paris, France', 'Lisbon']);
    assert.deepEqual(places(['London, ON, Canada', 'London, UK'], ['Canada', 'United Kingdom']), ['London, ON, Canada', 'London, UK']);
  });

  it('drops a country once a city in it is named, and prints it when none is', () => {
    assert.deepEqual(places(['United States', 'Austin, TX'], US), ['Austin, TX']);
    assert.deepEqual(places(['Canada', 'Paris, France']), ['Canada', 'Paris, France']);
    assert.deepEqual(places('USA', US), ['United States']);
    assert.deepEqual(places([], CANADA), ['Canada']);
    assert.deepEqual(places([], []), []);
  });

  it('reads the remote part of a place, with where it is remote in', () => {
    assert.deepEqual(places('Remote, USA, United States', US), ['Remote (US)']);
    assert.deepEqual(places('Ireland (Remote-First)', ['Ireland']), ['Remote (Ireland)']);
    assert.deepEqual(places(['United States', 'Remote'], US), ['Remote (US)']);
  });
});

describe('a remote role', () => {
  it('says the countries it is remote in, and how many more', () => {
    assert.equal(remoteLabel({ countries: ['United States', 'Canada'] }, 3), 'Remote (US, Canada)');
    assert.equal(remoteLabel({ countries: ['United Kingdom', 'France', 'Spain'] }, 1), 'Remote (UK, +2)');
    assert.equal(remoteLabel({ countries: ['Other'] }, 3), 'Remote');
  });

  it('never prints the catalog’s own word for "somewhere we do not list"', () => {
    assert.deepEqual(namedCountries({ countries: ['Other', 'Canada'] }), ['Canada']);
    assert.deepEqual(namedCountries({}), []);
  });
});
