import test from 'node:test';
import assert from 'node:assert/strict';
import {
  __resetAddressSuggestRateLimitForTests,
  executeAddressSuggest,
  normalizeUsState,
  normalizeZipCode,
  parseNominatimResults,
  parsePhotonFeatures,
  rankAndDedupeSuggestions,
} from '../api/address-suggest.ts';

test('normalizeUsState converts full names and preserves 2-letter abbreviations', () => {
  assert.equal(normalizeUsState('Utah'), 'UT');
  assert.equal(normalizeUsState('ut'), 'UT');
  assert.equal(normalizeUsState('Idaho'), 'ID');
  assert.equal(normalizeUsState(''), '');
});

test('normalizeZipCode extracts 5-digit ZIP cleanly', () => {
  assert.equal(normalizeZipCode('84096-1234'), '84096');
  assert.equal(normalizeZipCode('UT 84095'), '84095');
  assert.equal(normalizeZipCode('invalid'), '');
});

test('parsePhotonFeatures extracts normalized US street suggestions and filters non-US hits', () => {
  const parsed = parsePhotonFeatures([
    {
      geometry: { coordinates: [-112.031, 40.508] },
      properties: {
        osm_id: 101,
        osm_type: 'N',
        countrycode: 'US',
        housenumber: '13400',
        street: 'S 5600 W',
        city: 'Herriman',
        state: 'Utah',
        postcode: '84096',
      },
    },
    {
      geometry: { coordinates: [2.35, 48.85] },
      properties: {
        osm_id: 202,
        osm_type: 'N',
        countrycode: 'FR',
        housenumber: '10',
        street: 'Rue de Rivoli',
        city: 'Paris',
      },
    },
  ]);

  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].streetAddress, '13400 S 5600 W');
  assert.equal(parsed[0].city, 'Herriman');
  assert.equal(parsed[0].state, 'UT');
  assert.equal(parsed[0].zipCode, '84096');
  assert.equal(parsed[0].secondaryLabel, 'Herriman, UT 84096');
});

test('parseNominatimResults normalizes house_number + road + postcode', () => {
  const parsed = parseNominatimResults([
    {
      place_id: 555,
      lat: '40.5622',
      lon: '-111.9297',
      display_name: '10400, South Redwood Road, South Jordan, Utah, 84095, United States',
      address: {
        house_number: '10400',
        road: 'South Redwood Road',
        city: 'South Jordan',
        state: 'Utah',
        postcode: '84095',
        country_code: 'us',
      },
    },
  ]);

  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].streetAddress, '10400 South Redwood Road');
  assert.equal(parsed[0].city, 'South Jordan');
  assert.equal(parsed[0].state, 'UT');
  assert.equal(parsed[0].zipCode, '84095');
});

test('rankAndDedupeSuggestions prioritizes Utah results near service area and deduplicates', () => {
  const ranked = rankAndDedupeSuggestions([
    {
      id: '1',
      streetAddress: '123 Main St',
      city: 'Boise',
      state: 'ID',
      zipCode: '83702',
      label: '123 Main St',
      secondaryLabel: 'Boise, ID 83702',
      lat: 43.61,
      lon: -116.2,
    },
    {
      id: '2',
      streetAddress: '123 Main St',
      city: 'Lehi',
      state: 'UT',
      zipCode: '84043',
      label: '123 Main St',
      secondaryLabel: 'Lehi, UT 84043',
      lat: 40.39,
      lon: -111.85,
    },
    {
      id: '3',
      streetAddress: '123 Main St',
      city: 'Lehi',
      state: 'UT',
      zipCode: '84043',
      label: '123 Main St',
      secondaryLabel: 'Lehi, UT 84043',
      lat: 40.39,
      lon: -111.85,
    },
  ]);

  assert.equal(ranked.length, 2);
  assert.equal(ranked[0].city, 'Lehi');
  assert.equal(ranked[1].city, 'Boise');
});

test('executeAddressSuggest skips upstream for queries shorter than 3 chars', async () => {
  __resetAddressSuggestRateLimitForTests();
  let fetchCalled = false;
  const mockFetch = (async () => {
    fetchCalled = true;
    return new Response('{}', { status: 200 });
  }) as unknown as typeof fetch;

  const res = await executeAddressSuggest({
    query: '12',
    clientIp: '127.0.0.1',
    fetchFn: mockFetch,
  });

  assert.equal(res.status, 200);
  assert.deepEqual(res.body.suggestions, []);
  assert.equal(fetchCalled, false);
});

test('executeAddressSuggest falls back to Nominatim when Photon fails', async () => {
  __resetAddressSuggestRateLimitForTests();
  const mockFetch = (async (url: string | URL | Request) => {
    const s = String(url);
    if (s.includes('photon.komoot.io')) {
      return new Response('Upstream Error', { status: 503 });
    }
    return new Response(
      JSON.stringify([
        {
          place_id: 99,
          lat: '40.5141',
          lon: '-112.033',
          address: {
            house_number: '5355',
            road: 'W Herriman Main St',
            city: 'Herriman',
            state: 'Utah',
            postcode: '84096',
            country_code: 'us',
          },
        },
      ]),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }) as unknown as typeof fetch;

  const res = await executeAddressSuggest({
    query: '5355 W Herriman',
    clientIp: '10.0.0.5',
    fetchFn: mockFetch,
  });

  assert.equal(res.status, 200);
  assert.equal(res.body.suggestions.length, 1);
  assert.equal(res.body.suggestions[0].streetAddress, '5355 W Herriman Main St');
  assert.equal(res.body.suggestions[0].zipCode, '84096');
});
