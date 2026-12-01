import test from 'node:test';
import assert from 'node:assert/strict';
import { ADVOCACY_EVENTS_DATA, TERMS_AGGREGATE } from './dataset';
import {
  buildCountyChronicleSeries,
  buildGitHubIssueSubmissionUrl,
  collectAdvocacyGroups,
  computeDaysBeforeNearestElection,
  computeEventAirQualityCrossRef,
  computeTermAdvocacyDensity,
  filterAdvocacyEvents,
  getCountyPartySegments,
  getTermIdForDate,
  validateAdvocacyEvent,
} from './advocacy';

test('advocacy_events.json contains 18-24 valid, fact-checked records with canonical 臺 names and https URLs', () => {
  const { events } = ADVOCACY_EVENTS_DATA;
  assert.ok(events.length >= 18 && events.length <= 24, `Expected 18-24 events, got ${events.length}`);

  const ids = new Set<string>();
  for (const ev of events) {
    const check = validateAdvocacyEvent(ev);
    assert.equal(check.valid, true, `Event ${ev.id} failed validation: ${check.errors.join(', ')}`);
    assert.equal(ids.has(ev.id), false, `Duplicate event ID: ${ev.id}`);
    ids.add(ev.id);

    // Ensure isPreElection strictly matches <= 90 days before Taiwan election dates
    const proximity = computeDaysBeforeNearestElection(ev.date);
    assert.ok(proximity, `Expected election proximity for ${ev.date}`);
    assert.equal(
      ev.isPreElection,
      proximity.isWithin90Days,
      `Event ${ev.id} (${ev.date}) isPreElection mismatch: expected ${proximity.isWithin90Days} (${proximity.days}d before ${proximity.electionLabel})`
    );
  }
});

test('validateAdvocacyEvent rejects non-https URLs and unnormalized 台 county names', () => {
  const bad = validateAdvocacyEvent({
    id: 'evt-bad',
    date: '2020-05-01',
    county: '台中市',
    title: '測試事件',
    eventType: 'press',
    groups: ['測試環團'],
    targets: ['local_gov'],
    isPreElection: false,
    summary: '摘要',
    sourceName: '測試媒體',
    sourceUrl: 'http://example.com/insecure',
  });
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.some((e) => e.includes('臺')));
  assert.ok(bad.errors.some((e) => e.includes('https://')));
});

test('buildCountyChronicleSeries builds 144 monthly points from 2014-12 through 2026-11 matching term structure', () => {
  const khh = buildCountyChronicleSeries('高雄市', TERMS_AGGREGATE);
  assert.equal(khh.length, 144);
  assert.equal(khh[0].key, '2014-12');
  assert.equal(khh[khh.length - 1].key, '2026-11');
  assert.equal(khh[0].termId, '2014-2018');
  assert.equal(khh[48].termId, '2018-2022');
  assert.equal(khh[96].termId, '2022-2026');

  // Verify total modeled AQI > 100 days per term stays tightly aligned with TERMS_AGGREGATE
  const term1Days = khh.slice(0, 48).reduce((s, p) => s + p.over100Days, 0);
  const actualTerm1Days = TERMS_AGGREGATE.counties['高雄市'].terms['2014-2018'].aqiOver100Days;
  assert.ok(
    Math.abs(term1Days - actualTerm1Days) / actualTerm1Days < 0.05,
    `Modeled term 1 bad days (${term1Days}) should closely match ${actualTerm1Days}`
  );
});

test('filterAdvocacyEvents filters cleanly by county, group, target, and preElectionMode', () => {
  const khhAll = filterAdvocacyEvents(ADVOCACY_EVENTS_DATA.events, { county: '高雄市' });
  assert.ok(khhAll.length >= 4);

  const khhPreOnly = filterAdvocacyEvents(ADVOCACY_EVENTS_DATA.events, {
    county: '高雄市',
    preElectionMode: 'only',
  });
  const khhPreExcluded = filterAdvocacyEvents(ADVOCACY_EVENTS_DATA.events, {
    county: '高雄市',
    preElectionMode: 'exclude',
  });
  assert.equal(khhPreOnly.length + khhPreExcluded.length, khhAll.length);
  assert.ok(khhPreOnly.every((e) => e.isPreElection === true));
  assert.ok(khhPreExcluded.every((e) => e.isPreElection === false));

  const localGovOnly = filterAdvocacyEvents(ADVOCACY_EVENTS_DATA.events, {
    county: '臺北市',
    target: 'local_gov',
  });
  assert.ok(localGovOnly.every((e) => e.targets.includes('local_gov')));
});

test('computeEventAirQualityCrossRef produces real PM2.5, island rank, and YoY delta', () => {
  const khh2017 = ADVOCACY_EVENTS_DATA.events.find((e) => e.id === 'evt-2017-1217-taichung-kaohsiung');
  assert.ok(khh2017);
  const ref = computeEventAirQualityCrossRef(khh2017, TERMS_AGGREGATE);
  assert.ok(ref);
  assert.equal(ref.monthKey, '2017-12');
  assert.equal(ref.termId, '2014-2018');
  assert.ok(ref.monthPm25 > ref.nationalMonthPm25);
  assert.ok(ref.islandRank >= 1 && ref.islandRank <= 22);
  assert.equal(ref.totalCounties, 22);
  assert.notEqual(ref.yoyDeltaPm25, null);
  assert.notEqual(ref.yoyDirection, 'unavailable');
});

test('computeTermAdvocacyDensity calculates exact events per 100 bad-air days across 3 terms', () => {
  const khhEvents = filterAdvocacyEvents(ADVOCACY_EVENTS_DATA.events, { county: '高雄市' });
  const rows = computeTermAdvocacyDensity('高雄市', khhEvents, TERMS_AGGREGATE);
  assert.equal(rows.length, 3);
  assert.equal(rows[0].termId, '2014-2018');
  assert.equal(rows[1].termId, '2018-2022');
  assert.equal(rows[2].termId, '2022-2026');

  for (const row of rows) {
    assert.ok(row.aqiOver100Days > 0);
    const expectedDensity = Math.round(((row.eventCount / row.aqiOver100Days) * 100) * 100) / 100;
    assert.equal(row.densityPer100BadDays, expectedDensity);
  }
});

test('getCountyPartySegments captures mid-term transition accurately & buildGitHubIssueSubmissionUrl includes prefilled params', () => {
  const khhSegments = getCountyPartySegments('高雄市');
  assert.equal(khhSegments.length, 3);
  assert.equal(khhSegments[1].party, 'kmt');
  assert.equal(khhSegments[2].party, 'dpp');

  assert.equal(getTermIdForDate('2017-12-17'), '2014-2018');
  assert.equal(getTermIdForDate('2020-01-20'), '2018-2022');
  assert.equal(getTermIdForDate('2024-10-30'), '2022-2026');

  const groups = collectAdvocacyGroups(ADVOCACY_EVENTS_DATA.events, '臺中市');
  assert.ok(groups.includes('爭好氣聯盟'));

  const url = buildGitHubIssueSubmissionUrl('台中市');
  assert.ok(url.startsWith('https://github.com/mosil/Chronicle-TW/issues/new?'));
  assert.ok(decodeURIComponent(url).includes('臺中市'));
});
