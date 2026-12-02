import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('city search merges Moscow fallbacks, excludes non-city namesakes and keeps distinct settlements', async (t) => {
  const source = (await readFile(new URL('../app/api/locations/route.js', import.meta.url), 'utf8'))
    .replace("import { NextResponse } from 'next/server';", 'const NextResponse = { json: (body, options) => ({ body, options }) };');
  const { GET } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });
  const feature = (osm_id, osm_value, extra = {}, coordinates = [37.617, 55.75]) => ({
    properties: { osm_id, osm_type: 'R', osm_value, type: osm_value, name: 'Москва', country: 'Россия', countrycode: 'RU', ...extra },
    geometry: { coordinates },
  });
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ features: [
    feature(1, 'state'),
    feature(2, 'city', { state: 'Москва' }),
    feature(3, 'river', { state: 'Москва' }),
    feature(4, 'administrative', { type: 'city', state: 'Москва' }),
    feature(5, 'village', { state: 'Кировская область' }, [49.108, 57.966]),
    feature(6, 'hotel', { name: 'Москва', city: 'Москва', street: 'Тестовая улица' }),
  ] }) });

  const scoped = await GET({ url: 'http://localhost/api/locations?q=москва&scope=city' });
  assert.equal(scoped.body.results.length, 2);
  assert.ok(scoped.body.results.every(row => row.kind === 'Город'));
  const capital = scoped.body.results.find(row => !row.region);
  assert.equal(capital.subtitle, 'Россия');
  assert.equal(capital.value, 'Москва');
  assert.equal(capital.lat, 55.75);
  assert.equal(capital.source, 'photon');
  assert.ok(scoped.body.results.find(row => row.subtitle.includes('Кировская область')));

  const general = await GET({ url: 'http://localhost/api/locations?q=москва&scope=general' });
  assert.equal(general.body.results.filter(row => row.kind === 'Город').length, 2);
  assert.ok(general.body.results.some(row => row.kind === 'Отель'), 'city cache must not remove hotels from general location search');
});

test('location API uses supported Photon parameters, recognizes hotel buildings, and retries empty results', async (t) => {
  const source = (await readFile(new URL('../app/api/locations/route.js', import.meta.url), 'utf8'))
    .replace("import { NextResponse } from 'next/server';", 'const NextResponse = { json: (body, options) => ({ body, options }) };');
  const { GET } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });
  let attempts = 0;
  globalThis.fetch = async (url) => {
    assert.equal(new URL(url).searchParams.has('lang'), false);
    attempts++;
    return { ok: true, json: async () => ({ features: attempts === 1 ? [] : [{
      properties: { name: 'Hilton Cologne', type: 'house', osm_value: 'hotel', osm_id: 328264591 },
      geometry: { coordinates: [6.9554425, 50.9432931] },
    }] }) };
  };
  const request = { url: 'http://localhost/api/locations?q=Hilton%20Cologne%20retry-regression' };
  const first = await GET(request);
  assert.equal(first.options.headers['Cache-Control'], 'no-store');
  const second = await GET(request);
  assert.equal(attempts, 2);
  assert.equal(second.body.results[0].kind, 'Отель');
  assert.equal(second.body.results[0].lat, 50.9432931);
  assert.equal(second.body.results[0].lon, 6.9554425);
});
