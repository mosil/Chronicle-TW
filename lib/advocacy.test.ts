import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { ADVOCACY_EVENTS_DATA, TERMS_AGGREGATE } from './dataset';
import {
  buildCountyChronicleSeries,
  buildGitHubIssueSubmissionUrl,
  buildMediaSearchUrl,
  collectAdvocacyGroupCounts,
  collectAdvocacyGroups,
  computeAdvocacyCoverageStats,
  resolveEventSource,
  computeDaysBeforeNearestElection,
  TAIWAN_ELECTION_DATES,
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
  SCOUT_SOURCES,
  collectScoutItems,
  dedupeAndFilterCandidates,
  extractArticleText,
  formatScoutIssueMarkdown,
  formatWeeklyPrMarkdown,
  isNewsDigestTitle,
  parseEinfoListItems,
  parseRssItems,
  refreshDataNotice,
  scoutAndVerifyNewEvents,
  selectAdvocacyItems,
  stringifyEventsPayload,
} from '../scripts/scout-advocacy-news.mjs';
import {
  backfillYearEvents,
  formatBackfillPrMarkdown,
  inferCountyFromText,
  inferTargetsFromText,
  isDuplicateAdvocacyCandidate,
  isWithin90DaysBeforeElection,
  matchAdvocacyGroups,
  upgradeUnverifiedEvents,
} from '../scripts/backfill-advocacy-events.mjs';

const REQUIRED_COUNTIES = [
  '臺中市',
  '高雄市',
  '臺北市',
  '新北市',
  '基隆市',
  '桃園市',
  '彰化縣',
  '雲林縣',
  '南投縣',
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
  '守護外木山行動小組',
];

test('advocacy_events.json contains 45+ valid events across required counties, all terms, core NGOs, and zero guessed article IDs', () => {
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
    // 最後一場已公告選舉之後的事件，沒有下一場投票日可比較
    if (!proximity && ev.date > TAIWAN_ELECTION_DATES[TAIWAN_ELECTION_DATES.length - 1].date) {
      assert.equal(ev.isPreElection, false);
      continue;
    }
    assert.ok(proximity, `Expected election proximity for ${ev.date}`);
    assert.equal(
      ev.isPreElection,
      proximity.isWithin90Days,
      `Event ${ev.id} (${ev.date}) isPreElection mismatch: expected ${proximity.isWithin90Days} (${proximity.days}d before ${proximity.electionLabel})`
    );
  }

  for (const county of REQUIRED_COUNTIES) {
    assert.ok(countiesCovered.has(county), `Missing required county coverage: ${county}`);
  }
  for (const term of ['2014-2018', '2018-2022', '2022-2026']) {
    assert.ok(termsCovered.has(term), `Missing term coverage: ${term}`);
  }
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
  const sample = ADVOCACY_EVENTS_DATA.events.find((e) => e.id === 'evt-2015-0122-taipei-songyan-trees');
  assert.ok(sample);
  const url = buildMediaSearchUrl(sample);
  assert.ok(url.startsWith('https://www.google.com/search?q='));
  const decoded = decodeURIComponent(url);
  assert.ok(decoded.includes('site:e-info.org.tw'));
  assert.ok(decoded.includes('site:news.pts.org.tw'));
  assert.ok(decoded.includes('site:coolloud.org.tw'));
  assert.ok(decoded.includes('site:cna.com.tw'));
  assert.ok(decoded.includes('2015'));
  assert.ok(decoded.includes('大巨蛋'));

  const counts = collectAdvocacyGroupCounts(ADVOCACY_EVENTS_DATA.events, 'all');
  assert.ok(counts.length >= 22);
  for (let i = 1; i < counts.length; i += 1) {
    assert.ok(counts[i - 1].count >= counts[i].count, 'NGO counts must be sorted descending');
  }
  const treeAlliance = counts.find((g) => g.name === '台灣護樹團體聯盟');
  assert.ok(treeAlliance && treeAlliance.count >= 4);
});

test('buildCountyChronicleSeries 只含有實測資料的月份，加總與任期超標天數相符', () => {
  const khh = buildCountyChronicleSeries('高雄市', TERMS_AGGREGATE);
  assert.equal(khh[0].key, '2014-12');
  assert.equal(khh[khh.length - 1].key, '2025-12');
  assert.equal(khh.length, 133);

  // 宜蘭縣 2015-04 有效日數不足，直接略過而不補值
  const yilan = buildCountyChronicleSeries('宜蘭縣', TERMS_AGGREGATE);
  assert.ok(!yilan.some((p) => p.key === '2015-04'));

  const term1Days = khh
    .filter((p) => p.key >= '2015-01' && p.key <= '2018-12')
    .reduce((s, p) => s + p.over100Days, 0);
  const expected = TERMS_AGGREGATE.counties['高雄市'].terms['2014-2018'].aqiOver100Days;
  assert.ok(Math.abs(term1Days - expected) / expected < 0.03, `${term1Days} 應接近 ${expected}`);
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
  assert.ok(treeEventsInTaichung.length >= 1);
  assert.ok(
    treeEventsInTaichung.every((e) => e.county === '臺中市' && e.groups.includes('台灣護樹團體聯盟'))
  );
});

test('computeEventAirQualityCrossRef produces real PM2.5, island rank, and YoY delta', () => {
  const khh2017 = ADVOCACY_EVENTS_DATA.events.find((e) => e.id === 'evt-2017-1217-taichung-kaohsiung');
  assert.ok(khh2017);
  const ref = computeEventAirQualityCrossRef(khh2017, TERMS_AGGREGATE);
  assert.ok(ref?.hasAirData);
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
    const inTerm = khhEvents.filter((e) => getTermIdForDate(e.date) === row.termId);
    assert.equal(row.eventCount, inTerm.length);
    // 密度只計入空品資料截止日以前的事件
    const covered = inTerm.filter((e) => !row.dataEnd || e.date <= row.dataEnd).length;
    const expectedDensity = Math.round(((covered / row.aqiOver100Days) * 100) * 100) / 100;
    assert.equal(row.densityPer100BadDays, expectedDensity);
  }
  assert.equal(rows[0].dataEnd, null);
  assert.equal(rows[2].dataEnd, '2025-12-31');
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
      <title>${ADVOCACY_EVENTS_DATA.events[0].title} - 公視新聞網</title>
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

test('computeAdvocacyCoverageStats computes accurate total, verified, fallback, county, and NGO counts', () => {
  const stats = computeAdvocacyCoverageStats(ADVOCACY_EVENTS_DATA.events);
  assert.equal(stats.totalEvents, ADVOCACY_EVENTS_DATA.events.length);
  // 每週採集會持續新增事件，只檢查不得少於基準筆數
  assert.ok(stats.totalEvents >= 52);
  assert.equal(stats.directVerifiedCount + stats.searchFallbackCount, stats.totalEvents);
  assert.ok(stats.countiesCount >= 12);
  assert.ok(stats.groupsCount >= 22);

  const mixed = computeAdvocacyCoverageStats([
    { ...ADVOCACY_EVENTS_DATA.events[0], linkVerified: true },
    { ...ADVOCACY_EVENTS_DATA.events[1], linkVerified: false },
  ]);
  assert.equal(mixed.totalEvents, 2);
  assert.equal(mixed.directVerifiedCount, 1);
  assert.equal(mixed.searchFallbackCount, 1);
});

test('backfill helpers accurately detect 90-day pre-election windows, NGOs (including tree-protection), counties, and duplicates', () => {
  // 2024-01-13 election: 90 days before is 2023-10-15
  assert.equal(isWithin90DaysBeforeElection('2023-10-15'), true);
  assert.equal(isWithin90DaysBeforeElection('2024-01-13'), true);
  assert.equal(isWithin90DaysBeforeElection('2023-10-14'), false);
  assert.equal(isWithin90DaysBeforeElection('2024-01-14'), false);

  const treeGroups = matchAdvocacyGroups('松菸護樹志工團與護樹聯盟赴臺中市府要求中火減煤');
  assert.ok(treeGroups.includes('松菸護樹志工團'));
  assert.ok(treeGroups.includes('台灣護樹團體聯盟'));

  const southGroups = matchAdvocacyGroups('南部反空污要求興達電廠加速除役');
  assert.ok(southGroups.includes('南部反空污大聯盟'));

  assert.equal(inferCountyFromText('中火二期燃氣環評在台中市引發關注'), '臺中市');
  assert.equal(inferCountyFromText('興達電廠與大林蒲居民發起連署'), '高雄市');

  const targets = inferTargetsFromText('環團向環境部與台中市府要求台電中火減煤');
  assert.ok(targets.includes('local_gov'));
  assert.ok(targets.includes('central_gov'));
  assert.ok(targets.includes('facility'));

  const sampleEv = ADVOCACY_EVENTS_DATA.events[0];
  assert.equal(
    isDuplicateAdvocacyCandidate(
      {
        date: sampleEv.date,
        county: sampleEv.county,
        title: `${sampleEv.title} - 公視新聞網`,
        sourceUrl: 'https://example.org/new-url',
      },
      ADVOCACY_EVENTS_DATA.events
    ),
    true
  );
  assert.equal(
    isDuplicateAdvocacyCandidate(
      {
        date: '2024-06-18',
        county: '花蓮縣',
        title: '花蓮全新獨立空品監測公民行動發表會',
        sourceUrl: 'https://e-info.org.tw/node/unique-999',
      },
      ADVOCACY_EVENTS_DATA.events
    ),
    false
  );
});

test('upgradeUnverifiedEvents upgrades ONLY on HTTP 200 + title keyword match and strictly refuses on mismatch/404/Google wrapper', async () => {
  const sampleEvents = [
    {
      ...ADVOCACY_EVENTS_DATA.events[0],
      id: 'evt-upgrade-ok',
      linkVerified: false,
      verifyKeywords: ['松菸', '護樹'],
    },
    {
      ...ADVOCACY_EVENTS_DATA.events[1],
      id: 'evt-upgrade-mismatch',
      linkVerified: false,
      verifyKeywords: ['松菸護樹', '綠肺'],
    },
    {
      ...ADVOCACY_EVENTS_DATA.events[2],
      id: 'evt-upgrade-404',
      linkVerified: false,
      verifyKeywords: ['禁燒生煤', '六輕'],
    },
  ];

  const mockFetch = (async (url: string) => {
    const decoded = decodeURIComponent(url);
    if (url.includes('news.google.com/rss/search')) {
      if (decoded.includes('松菸 護樹')) {
        return new Response(
          `<?xml version="1.0"?><rss><channel><item>
            <title>松菸護樹保衛都市綠肺行動登場 - 公視新聞網</title>
            <link>https://news.pts.org.tw/article/verified-songyan</link>
            <pubDate>Wed, 21 Jan 2015 08:00:00 GMT</pubDate>
            <source>公視新聞網</source>
          </item></channel></rss>`,
          { status: 200 }
        );
      }
      if (decoded.includes('松菸護樹')) {
        return new Response(
          `<?xml version="1.0"?><rss><channel><item>
            <title>無關體育新聞標題 - 測試媒體</title>
            <link>https://news.pts.org.tw/article/wrong-title</link>
            <pubDate>Tue, 21 Apr 2015 08:00:00 GMT</pubDate>
            <source>測試媒體</source>
          </item></channel></rss>`,
          { status: 200 }
        );
      }
      return new Response(
        `<?xml version="1.0"?><rss><channel><item>
          <title>雲林六輕禁燒生煤 - 測試媒體</title>
          <link>https://news.pts.org.tw/article/missing-404</link>
          <pubDate>Tue, 19 May 2015 08:00:00 GMT</pubDate>
          <source>測試媒體</source>
        </item></channel></rss>`,
        { status: 200 }
      );
    }

    if (url === 'https://news.pts.org.tw/article/verified-songyan') {
      const resp = new Response(
        '<html><head><title>松菸護樹保衛都市綠肺行動登場｜公視新聞網</title></head></html>',
        { status: 200 }
      );
      Object.defineProperty(resp, 'url', { value: url });
      return resp;
    }
    if (url === 'https://news.pts.org.tw/article/wrong-title') {
      const resp = new Response(
        '<html><head><title>職棒開幕戰降雨延賽公告</title></head></html>',
        { status: 200 }
      );
      Object.defineProperty(resp, 'url', { value: url });
      return resp;
    }
    return new Response('Not Found', { status: 404 });
  }) as unknown as typeof fetch;

  const result = await upgradeUnverifiedEvents(sampleEvents, {
    fetchImpl: mockFetch,
    limit: 10,
    throttleMs: 0,
  });

  assert.equal(result.upgraded.length, 1);
  assert.equal(result.skipped.length, 2);

  const upgradedEv = result.events.find((e) => e.id === 'evt-upgrade-ok');
  assert.ok(upgradedEv);
  assert.equal(upgradedEv.linkVerified, true);
  assert.equal(upgradedEv.sourceUrl, 'https://news.pts.org.tw/article/verified-songyan');

  const mismatchEv = result.events.find((e) => e.id === 'evt-upgrade-mismatch');
  assert.ok(mismatchEv);
  assert.equal(mismatchEv.linkVerified, false);
  assert.equal(mismatchEv.sourceUrl, sampleEvents[1].sourceUrl);

  const notFoundEv = result.events.find((e) => e.id === 'evt-upgrade-404');
  assert.ok(notFoundEv);
  assert.equal(notFoundEv.linkVerified, false);
  assert.equal(notFoundEv.sourceUrl, sampleEvents[2].sourceUrl);

  const prMd = formatBackfillPrMarkdown({
    mode: 'upgrade',
    runDateIso: '2026-12-01',
    processedCount: 3,
    upgraded: result.upgraded,
    skipped: result.skipped,
    totalAfter: result.events.length,
    verifiedAfter: 1,
  });
  assert.ok(prMd.includes('實測直連驗證'));
  assert.ok(prMd.includes('https://news.pts.org.tw/article/verified-songyan'));
});

test('backfillYearEvents and scoutAndVerifyNewEvents strictly verify articles and build PR markdown', async () => {
  const rssXml = `<?xml version="1.0" encoding="UTF-8"?>
  <rss version="2.0"><channel>
    <item>
      <title>台灣護樹團體聯盟聯合環團於臺中發起都市綠肺抗空污記者會 - 環境資訊中心</title>
      <link>https://e-info.org.tw/node/verified-2024-tree</link>
      <pubDate>Thu, 15 Aug 2024 03:00:00 GMT</pubDate>
      <source>環境資訊中心</source>
      <description>台灣護樹團體聯盟與中臺灣環團呼籲市府保留老樹降低熱島與空污。</description>
    </item>
    <item>
      <title>爭好氣聯盟呼籲中火減煤卻跳轉錯題頁 - 公視新聞網</title>
      <link>https://news.pts.org.tw/article/mismatched-topic</link>
      <pubDate>Fri, 16 Aug 2024 03:00:00 GMT</pubDate>
      <source>公視新聞網</source>
      <description>爭好氣聯盟召開記者會。</description>
    </item>
  </channel></rss>`;

  const mockFetch = (async (url: string) => {
    if (url.includes('news.google.com/rss/search')) {
      return new Response(rssXml, { status: 200 });
    }
    if (url === 'https://e-info.org.tw/node/verified-2024-tree') {
      const resp = new Response(
        '<html><head><title>台灣護樹團體聯盟於臺中發起都市綠肺抗空污記者會｜環境資訊中心</title></head></html>',
        { status: 200 }
      );
      Object.defineProperty(resp, 'url', { value: url });
      return resp;
    }
    if (url === 'https://news.pts.org.tw/article/mismatched-topic') {
      const resp = new Response(
        '<html><head><title>本週電影票房排行榜</title></head></html>',
        { status: 200 }
      );
      Object.defineProperty(resp, 'url', { value: url });
      return resp;
    }
    return new Response('Not Found', { status: 404 });
  }) as unknown as typeof fetch;

  const backfill = await backfillYearEvents(ADVOCACY_EVENTS_DATA.events, 2024, {
    fetchImpl: mockFetch,
    queries: ['台灣護樹團體聯盟 護樹'],
    limit: 5,
    throttleMs: 0,
  });

  assert.equal(backfill.added.length, 1);
  assert.equal(backfill.added[0].county, '臺中市');
  assert.equal(backfill.added[0].linkVerified, true);
  assert.equal(backfill.added[0].isPreElection, false);
  assert.ok(backfill.added[0].groups.includes('台灣護樹團體聯盟'));

  const parsedItems = parseRssItems(rssXml, 'Google News｜測試');
  const weekly = await scoutAndVerifyNewEvents(parsedItems, ADVOCACY_EVENTS_DATA.events, {
    fetchImpl: mockFetch,
    maxItems: 5,
    throttleMs: 0,
  });
  assert.equal(weekly.addedEvents.length, 1);
  assert.equal(weekly.skippedCandidates.length, 1);

  const weeklyMd = formatWeeklyPrMarkdown({
    runDateIso: '2026-12-01',
    scannedFeeds: 7,
    failedFeeds: [],
    addedEvents: weekly.addedEvents,
    skippedCandidates: weekly.skippedCandidates,
    totalAfter: weekly.events.length,
    verifiedAfter: 1,
  });
  assert.ok(weeklyMd.includes('每週環團空污與護樹公開報導自動補登'));
  assert.ok(weeklyMd.includes('https://e-info.org.tw/node/verified-2024-tree'));
});

const EINFO_CARD = (node: number, day: string, title: string, summary: string) =>
  `<li class="x"><article class="card"><a href="/node/${node}"><span></span></a><time class="date">${day}</time><div class="title"><p>${title}</p></div><div class="summary"><p>${summary}</p></div></article></li>`;

test('每週採集來源不使用 Google News，且一律為 https', () => {
  for (const source of SCOUT_SOURCES) {
    const url = new URL(source.url);
    assert.equal(url.protocol, 'https:');
    assert.ok(!url.hostname.endsWith('google.com'), source.label);
  }
});

test('標題只寫「環團」時從文章內文找出團體，並略過多則彙整頁與舊聞', async () => {
  const items = parseEinfoListItems(
    [
      EINFO_CARD(900001, '2026年12月21日', '協和電廠擬增建燃氣機組 環團公布研究報告', '台電規劃汰換基隆協和電廠燃油機組，環團召開記者會說明空污影響。後續'),
      EINFO_CARD(900002, '2026年12月20日', '某市府規劃新資料中心、某國連日豪雨釀災、某城市低排放區減排有成', '環團籲改善空品。'),
      EINFO_CARD(900003, '2026年1月5日', '中火減煤 環團記者會', '環團要求減煤。'),
      EINFO_CARD(900004, '2026年12月19日', '空污科普：什麼是懸浮微粒', '介紹懸浮微粒的來源。'),
      EINFO_CARD(900005, '2026年12月18日', '高雄空污加嚴標準上路 環團呼籲擴大', '環團呼籲。'),
    ].join('')
  ).map((item) => ({ ...item, topicImplied: true }));
  assert.equal(items.length, 5);
  assert.equal(items[0].link, 'https://e-info.org.tw/node/900001');
  assert.equal(items[2].date, '2026-01-05');

  const selected = selectAdvocacyItems([...items, items[0]], { sinceIso: '2026-11-25' });
  assert.deepEqual(
    selected.map((item) => item.link.slice(-6)),
    ['900001', '900002', '900005']
  );

  const pages: Record<string, string> = {
    '900001': '<title>協和電廠擬增建燃氣機組 環團公布研究報告</title><article>蠻野心足生態協會召開記者會</article>',
    '900005':
      '<title>高雄空污加嚴標準上路 環團呼籲擴大</title><nav>地球公民基金會</nav><article>內文沒有寫出團體名稱</article>',
  };
  const fetchImpl = (async (url: string) => {
    const resp = new Response(pages[url.slice(-6)] ?? '', { status: pages[url.slice(-6)] ? 200 : 404 });
    Object.defineProperty(resp, 'url', { value: url });
    return resp;
  }) as unknown as typeof fetch;

  const result = await scoutAndVerifyNewEvents(selected, [], { fetchImpl, throttleMs: 0 });
  assert.equal(result.addedEvents.length, 1);
  const [added] = result.addedEvents;
  assert.deepEqual(added.groups, ['台灣蠻野心足生態協會']);
  assert.equal(added.county, '基隆市');
  assert.equal(added.linkVerified, true);
  assert.equal(added.groupsNeedReview, true);
  assert.ok(added.summary.endsWith('。'));
  assert.ok(!('groupsNeedReview' in result.events[0]), '審核用標記不可寫進正式資料');
  assert.equal(result.skippedCandidates.length, 2);
  assert.ok(result.skippedCandidates.some((s) => s.reason.includes('彙整')));
});

test('來源連線失敗或版面改變時列為失效，且不影響其他來源', async () => {
  const rss =
    '<rss><channel><item><title>測試</title><link>https://example.org/a</link><pubDate>Mon, 21 Dec 2026 17:00:00 GMT</pubDate></item><item><title>沒有日期</title><link>https://example.org/b</link></item></channel></rss>';
  const sources = [
    { label: '正常', sourceName: '正常', kind: 'rss', url: 'https://example.org/ok' },
    { label: '失效', sourceName: '失效', kind: 'rss', url: 'https://example.org/404' },
    { label: '改版', sourceName: '改版', kind: 'einfo-list', url: 'https://example.org/changed' },
  ];
  const fetchImpl = (async (url: string) => {
    if (url.endsWith('/ok')) return new Response(rss, { status: 200 });
    if (url.endsWith('/changed')) return new Response('<html>新版面</html>', { status: 200 });
    return new Response('', { status: 404 });
  }) as unknown as typeof fetch;

  const result = await collectScoutItems(sources as typeof SCOUT_SOURCES, { fetchImpl, retryDelayMs: 0 });
  assert.equal(result.items.length, 1, '沒有日期的項目不可用今天代替');
  assert.equal(result.items[0].date, '2026-12-22', '日期採臺灣時間');
  assert.equal(result.failedFeeds.length, 2);
  assert.ok(result.failedFeeds[0].includes('HTTP 404'));
  assert.ok(result.failedFeeds[1].includes('版面可能已改'));
});

test('寫回事件檔時維持原排版，並同步說明文字的筆數', () => {
  const raw = readFileSync(new URL('../public/data/events/advocacy_events.json', import.meta.url), 'utf8');
  assert.equal(stringifyEventsPayload(JSON.parse(raw)), raw);

  const notice = refreshDataNotice('本編年史收錄 2015–2025 年全臺 12 縣市、52 筆民間事件', [
    { date: '2015-01-01', county: '臺北市' },
    { date: '2026-12-21', county: '基隆市' },
  ]);
  assert.equal(notice, '本編年史收錄 2015–2026 年全臺 2 縣市、2 筆民間事件');
  assert.equal(isNewsDigestTitle('台中、彰化、南投環團聯合要求中火減煤'), false);
  assert.equal(extractArticleText('<nav>綠盟</nav><p>沒有文章區塊</p>'), '');
});

test('原文失效時改連網頁備份，沒有備份就不顯示', () => {
  const base = { ...ADVOCACY_EVENTS_DATA.events[0], linkDead: undefined, archiveUrl: undefined };
  const archiveUrl = `https://web.archive.org/web/20260101000000/${base.sourceUrl}`;
  assert.deepEqual(resolveEventSource(base), { url: base.sourceUrl, kind: 'direct' });
  assert.deepEqual(resolveEventSource({ ...base, archiveUrl }), { url: base.sourceUrl, kind: 'direct' });
  assert.deepEqual(resolveEventSource({ ...base, linkDead: true, archiveUrl }), {
    url: archiveUrl,
    kind: 'archive',
  });
  assert.equal(resolveEventSource({ ...base, linkDead: true }), null);
  assert.equal(validateAdvocacyEvent({ ...base, archiveUrl }).valid, true);
  assert.equal(validateAdvocacyEvent({ ...base, archiveUrl: 'https://example.com/a' }).valid, false);
});

test('連結健康檢查只把確定失效的標成失效，並在恢復後解除', async () => {
  const { refreshLinkHealth } = await import('../scripts/check-link-health.mjs');
  const page = (title: string, status = 200) =>
    new Response(`<html><head><title>${title}</title></head></html>`, { status });
  const fetchImpl = (async (input: string) => {
    const url = String(input);
    if (url.startsWith('https://archive.org/wayback/available')) {
      const hit = decodeURIComponent(url).includes('/gone');
      return Response.json({
        archived_snapshots: hit
          ? {
              closest: {
                available: true,
                status: '200',
                url: 'http://web.archive.org/web/20260101000000/https://news.test/gone',
              },
            }
          : {},
      });
    }
    if (url.endsWith('/ok') || url.endsWith('/back')) return page('反空污遊行');
    if (url.endsWith('/gone') || url.endsWith('/lost')) return page('找不到', 404);
    if (url.endsWith('/changed')) return page('今日股市行情');
    if (url.endsWith('/blocked')) return page('', 403);
    throw new Error('連線逾時');
  }) as unknown as typeof fetch;
  const make = (name: string, extra = {}) => ({
    id: name,
    sourceUrl: `https://news.test/${name}`,
    linkVerified: true,
    verifyKeywords: ['反空污'],
    ...extra,
  });
  const records: Array<Record<string, unknown>> = [
    make('ok'),
    make('back', { linkDead: true }),
    make('gone'),
    make('lost'),
    make('changed'),
    make('blocked'),
    make('timeout'),
  ];
  const report = await refreshLinkHealth(records, { fetchImpl, retryDelayMs: 0 });
  const byId = Object.fromEntries(records.map((r) => [r.id as string, r]));

  assert.equal(report.checked, 7);
  assert.deepEqual(report.dead.map((d: { id: string }) => d.id).sort(), ['changed', 'gone', 'lost']);
  assert.deepEqual(report.unsure.map((d: { id: string }) => d.id).sort(), ['blocked', 'timeout']);
  assert.equal(byId.gone.archiveUrl, 'https://web.archive.org/web/20260101000000/https://news.test/gone');
  assert.equal(byId.lost.archiveUrl, undefined);
  assert.equal(byId.back.linkDead, undefined);
  assert.equal(byId.blocked.linkDead, undefined);
});
