import test from 'node:test';
import assert from 'node:assert/strict';
import { ADVOCACY_EVENTS_DATA, TERMS_AGGREGATE } from './dataset';
import {
  buildCountyChronicleSeries,
  buildGitHubIssueSubmissionUrl,
  buildMediaSearchUrl,
  collectAdvocacyGroupCounts,
  collectAdvocacyGroups,
  computeDaysBeforeNearestElection,
  computeEventAirQualityCrossRef,
  computeTermAdvocacyDensity,
  filterAdvocacyEvents,
  getCountyPartySegments,
  getTermIdForDate,
  hasGuessedArticleIdUrl,
  validateAdvocacyEvent,
} from './advocacy';
import {
  auditAdvocacyEvents,
  extractHtmlTitle,
  isGuessedArticleIdUrl,
  verifyTitleAgainstKeywords,
} from '../scripts/verify-advocacy-links.mjs';
import {
  dedupeAndFilterCandidates,
  formatScoutIssueMarkdown,
  parseRssItems,
} from '../scripts/scout-advocacy-news.mjs';

const REQUIRED_12_COUNTIES = [
  '臺中市',
  '高雄市',
  '臺北市',
  '新北市',
  '基隆市',
  '桃園市',
  '彰化縣',
  '雲林縣',
  '嘉義市',
  '臺南市',
  '屏東縣',
  '花蓮縣',
];

const REQUIRED_NGOS = [
  '台灣護樹團體聯盟',
  '松菸護樹志工團',
  '台灣健康空氣行動聯盟',
  '南部反空污大聯盟',
  '爭好氣聯盟',
  '高雄健康空氣行動聯盟',
  '要健康婆婆媽媽團',
  '彰化縣醫療界聯盟',
  '主婦聯盟環境保護基金會',
  '主婦聯盟環境保護基金會台中分會',
  '地球公民基金會',
  '綠色公民行動聯盟',
  '台灣水資源保育聯盟',
  '彰化縣環境保護聯盟',
  '台灣環境保護聯盟',
  '看守台灣協會',
  '台灣蠻野心足生態協會',
  '環境權保障基金會',
  '雲林淺海養殖協會',
  '屏東環境保護聯盟',
  '台南社區大學環境行動小組',
  '守護外木山行動小組',
];

test('advocacy_events.json contains 45+ valid events across 12 counties, 3 terms, 21+ NGOs, and zero guessed article IDs', () => {
  const { events } = ADVOCACY_EVENTS_DATA;
  assert.ok(events.length >= 45, `Expected at least 45 events, got ${events.length}`);

  const ids = new Set<string>();
  const countiesCovered = new Set<string>();
  const termsCovered = new Set<string>();
  const allGroups = new Set<string>();

  for (const ev of events) {
    const check = validateAdvocacyEvent(ev);
    assert.equal(check.valid, true, `Event ${ev.id} failed validation: ${check.errors.join(', ')}`);
    assert.equal(ids.has(ev.id), false, `Duplicate event ID: ${ev.id}`);
    ids.add(ev.id);

    countiesCovered.add(ev.county);
    termsCovered.add(getTermIdForDate(ev.date));
    for (const g of ev.groups) allGroups.add(g);

    assert.equal(typeof ev.linkVerified, 'boolean', `Event ${ev.id} missing boolean linkVerified`);
    assert.ok(
      Array.isArray(ev.verifyKeywords) && ev.verifyKeywords.length >= 2,
      `Event ${ev.id} should provide verifyKeywords`
    );

    if (!ev.linkVerified) {
      assert.equal(
        hasGuessedArticleIdUrl(ev.sourceUrl),
        false,
        `Unverified event ${ev.id} must never carry guessed article-ID URL: ${ev.sourceUrl}`
      );
    }

    // Ensure isPreElection strictly matches <= 90 days before Taiwan election dates
    const proximity = computeDaysBeforeNearestElection(ev.date);
    assert.ok(proximity, `Expected election proximity for ${ev.date}`);
    assert.equal(
      ev.isPreElection,
      proximity.isWithin90Days,
      `Event ${ev.id} (${ev.date}) isPreElection mismatch: expected ${proximity.isWithin90Days} (${proximity.days}d before ${proximity.electionLabel})`
    );
  }

  for (const county of REQUIRED_12_COUNTIES) {
    assert.ok(countiesCovered.has(county), `Missing required county coverage: ${county}`);
  }
  assert.deepEqual(Array.from(termsCovered).sort(), ['2014-2018', '2018-2022', '2022-2026']);
  for (const ngo of REQUIRED_NGOS) {
    assert.ok(allGroups.has(ngo), `Missing required NGO: ${ngo}`);
  }
});

test('validateAdvocacyEvent rejects non-https URLs, unnormalized 台 names, and unverified guessed article IDs', () => {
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
    linkVerified: false,
  });
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.some((e) => e.includes('臺')));
  assert.ok(bad.errors.some((e) => e.includes('https://')));

  const guessed = validateAdvocacyEvent({
    id: 'evt-guessed-id',
    date: '2020-05-01',
    county: '臺中市',
    title: '猜測網址測試',
    eventType: 'press',
    groups: ['台灣護樹團體聯盟'],
    targets: ['local_gov'],
    isPreElection: false,
    summary: '摘要',
    sourceName: '環境資訊中心',
    sourceUrl: 'https://e-info.org.tw/node/112299',
    linkVerified: false,
  });
  assert.equal(guessed.valid, false);
  assert.ok(guessed.errors.some((e) => e.includes('單篇新聞 ID')));
});

test('buildMediaSearchUrl locks trusted Taiwan media domains and collectAdvocacyGroupCounts sorts descending', () => {
  const sample = ADVOCACY_EVENTS_DATA.events.find((e) => e.id === 'evt-2015-0121-taipei-songyan-trees');
  assert.ok(sample);
  const url = buildMediaSearchUrl(sample);
  assert.ok(url.startsWith('https://www.google.com/search?q='));
  const decoded = decodeURIComponent(url);
  assert.ok(decoded.includes('site:e-info.org.tw'));
  assert.ok(decoded.includes('site:news.pts.org.tw'));
  assert.ok(decoded.includes('site:coolloud.org.tw'));
  assert.ok(decoded.includes('site:cna.com.tw'));
  assert.ok(decoded.includes('2015'));
  assert.ok(decoded.includes('松菸'));

  const counts = collectAdvocacyGroupCounts(ADVOCACY_EVENTS_DATA.events, 'all');
  assert.ok(counts.length >= 22);
  for (let i = 1; i < counts.length; i += 1) {
    assert.ok(counts[i - 1].count >= counts[i].count, 'NGO counts must be sorted descending');
  }
  const treeAlliance = counts.find((g) => g.name === '台灣護樹團體聯盟');
  assert.ok(treeAlliance && treeAlliance.count >= 5);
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
  assert.ok(khhAll.length >= 6);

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

  const treeEventsInTaichung = filterAdvocacyEvents(ADVOCACY_EVENTS_DATA.events, {
    county: '臺中市',
    group: '台灣護樹團體聯盟',
  });
  assert.ok(treeEventsInTaichung.length >= 4);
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
  assert.ok(groups.includes('台灣護樹團體聯盟'));

  const url = buildGitHubIssueSubmissionUrl('台中市');
  assert.ok(url.startsWith('https://github.com/mosil/Chronicle-TW/issues/new?'));
  assert.ok(decodeURIComponent(url).includes('臺中市'));
});

test('verify-advocacy-links.mjs validates title keywords, catches mismatches/404s, and blocks guessed IDs', async () => {
  assert.equal(isGuessedArticleIdUrl('https://e-info.org.tw/node/112299'), true);
  assert.equal(isGuessedArticleIdUrl('https://news.pts.org.tw/article/335449'), true);
  assert.equal(isGuessedArticleIdUrl('https://www.google.com/search?q=test'), false);

  assert.equal(extractHtmlTitle('<html><head><title>中火二期環評｜公視新聞網</title></head></html>'), '中火二期環評｜公視新聞網');
  assert.equal(verifyTitleAgainstKeywords('中火二期環評｜公視新聞網', ['中火', '環評']).matched, true);
  assert.equal(verifyTitleAgainstKeywords('海龜保育與潮間帶調查｜環境資訊中心', ['中火', '反空污']).matched, false);

  const mockFetch = (async (url: string) => {
    if (url.includes('good-article')) {
      return new Response('<html><head><title>臺中反空污遊行登場｜公視新聞</title></head></html>', {
        status: 200,
      });
    }
    if (url.includes('wrong-topic')) {
      return new Response('<html><head><title>今日氣象預報與海浪警訊</title></head></html>', {
        status: 200,
      });
    }
    return new Response('Not Found', { status: 404 });
  }) as unknown as typeof fetch;

  const audit = await auditAdvocacyEvents(
    [
      {
        id: 'ok-direct',
        sourceUrl: 'https://news.pts.org.tw/article/good-article',
        linkVerified: true,
        verifyKeywords: ['反空污', '臺中'],
      },
      {
        id: 'bad-topic',
        sourceUrl: 'https://news.pts.org.tw/article/wrong-topic',
        linkVerified: true,
        verifyKeywords: ['中火', '反空污'],
      },
      {
        id: 'bad-404',
        sourceUrl: 'https://news.pts.org.tw/article/missing-404',
        linkVerified: true,
        verifyKeywords: ['空污'],
      },
      {
        id: 'bad-guessed',
        sourceUrl: 'https://e-info.org.tw/node/999999',
        linkVerified: false,
      },
    ],
    { fetchImpl: mockFetch }
  );

  assert.equal(audit.total, 4);
  assert.equal(audit.directVerifiedCount, 3);
  assert.equal(audit.searchFallbackCount, 1);
  assert.equal(audit.failures.length, 3);
  assert.ok(audit.failures.some((f: { id: string }) => f.id === 'bad-topic'));
  assert.ok(audit.failures.some((f: { id: string }) => f.id === 'bad-404'));
  assert.ok(audit.failures.some((f: { id: string }) => f.id === 'bad-guessed'));
});

test('scout-advocacy-news.mjs parses RSS XML, deduplicates existing records, and formats Issue markdown', () => {
  const sampleRss = `<?xml version="1.0" encoding="UTF-8"?>
  <rss version="2.0"><channel>
    <item>
      <title>中火二期燃氣機組環評大會場外跨團體聯合抗議 - 公視新聞網</title>
      <link>https://news.pts.org.tw/article/already-covered</link>
      <pubDate>Wed, 30 Oct 2024 08:00:00 GMT</pubDate>
      <source>公視新聞網</source>
      <description>重複標題測試</description>
    </item>
    <item>
      <title>台灣護樹團體聯盟聯合環團赴臺中市府要求保存都市綠肺減緩空污 - 環境資訊中心</title>
      <link>https://e-info.org.tw/node/240999</link>
      <pubDate>Mon, 30 Nov 2026 02:00:00 GMT</pubDate>
      <source>環境資訊中心</source>
      <description>護樹與空品團體提出都市林蔭滯塵建議。</description>
    </item>
  </channel></rss>`;

  const parsed = parseRssItems(sampleRss, 'Google News｜台灣護樹團體聯盟');
  assert.equal(parsed.length, 2);

  const candidates = dedupeAndFilterCandidates(parsed, ADVOCACY_EVENTS_DATA.events, { maxItems: 10 });
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].draft.county, '臺中市');
  assert.equal(candidates[0].draft.linkVerified, false);
  assert.ok(candidates[0].draft.groups.includes('台灣護樹團體聯盟'));

  const md = formatScoutIssueMarkdown(candidates, {
    scannedFeeds: 7,
    failedFeeds: [],
    runDateIso: '2026-12-01',
  });
  assert.ok(md.includes('絕不會自動覆寫 `public/data/events/advocacy_events.json`'));
  assert.ok(md.includes('台灣護樹團體聯盟'));
});
