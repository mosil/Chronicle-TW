import { normalizeCountyName } from './air-quality';
import { ACCUMULATING_TERM, getTimelineEndIso } from './currentTerm';
import type {
  AdvocacyEventRecord,
  AdvocacyEventType,
  AdvocacyTarget,
  GoverningPartyCode,
  PreElectionFilterMode,
  SelectableTermId,
  TermId,
  TermsAggregateFile,
} from './types';

export const TIMELINE_START_ISO = '2014-12-25';
/** 尚無新任期觀測時的時間軸終點；畫面應以 getTimelineEndIso() 依最新觀測取得 */
export const TIMELINE_END_ISO = getTimelineEndIso(null);

/** 已有完整統計的三屆任期；進行中的新任期見 lib/currentTerm.ts */
export const TERM_BANDS_META: {
  termId: TermId;
  label: string;
  shortLabel: string;
  start: string;
  end: string;
}[] = [
  {
    termId: '2014-2018',
    label: '2014–2018 任期',
    shortLabel: '2014–2018',
    start: '2014-12-25',
    end: '2018-12-24',
  },
  {
    termId: '2018-2022',
    label: '2018–2022 任期',
    shortLabel: '2018–2022',
    start: '2018-12-25',
    end: '2022-12-24',
  },
  {
    termId: '2022-2026',
    label: '2022–2026 任期',
    shortLabel: '2022–2026',
    start: '2022-12-25',
    end: '2026-12-24',
  },
];

export const ADVOCACY_EVENT_TYPE_META: Record<
  AdvocacyEventType,
  {
    label: string;
    shortLabel: string;
    paperColor: string;
    castleColor: string;
    paperBg: string;
    castleBg: string;
  }
> = {
  protest: {
    label: '街頭遊行抗議',
    shortLabel: '遊行抗議',
    paperColor: '#B53B2C',
    castleColor: '#FF7082',
    paperBg: '#FCEBE7',
    castleBg: '#3D1522',
  },
  press: {
    label: '記者會與公開聲明',
    shortLabel: '記者會聲明',
    paperColor: '#A36A1B',
    castleColor: '#F2C76B',
    paperBg: '#FBF1DB',
    castleBg: '#362712',
  },
  hearing: {
    label: '環評與公聽會倡議',
    shortLabel: '環評公聽會',
    paperColor: '#2E6278',
    castleColor: '#76C9F0',
    paperBg: '#E6F2F6',
    castleBg: '#162C3C',
  },
};

export const ADVOCACY_TARGET_META: Record<
  AdvocacyTarget,
  { label: string; shortLabel: string }
> = {
  local_gov: { label: '地方縣市政府', shortLabel: '地方政府' },
  central_gov: { label: '中央部會', shortLabel: '中央部會' },
  facility: { label: '國營或大型設施', shortLabel: '大型設施' },
  candidates: { label: '全體選舉候選人', shortLabel: '選舉候選人' },
};

export const GOVERNING_PARTY_META: Record<
  GoverningPartyCode,
  {
    label: string;
    paperFill: string;
    castleFill: string;
    dotColor: string;
  }
> = {
  kmt: {
    label: '中國國民黨',
    paperFill: 'rgba(59, 113, 184, 0.14)',
    castleFill: 'rgba(84, 152, 232, 0.22)',
    dotColor: '#4B82C4',
  },
  dpp: {
    label: '民主進步黨',
    paperFill: 'rgba(52, 138, 86, 0.14)',
    castleFill: 'rgba(67, 179, 122, 0.21)',
    dotColor: '#3C9B63',
  },
  tpp: {
    label: '台灣民眾黨',
    paperFill: 'rgba(46, 156, 158, 0.16)',
    castleFill: 'rgba(66, 194, 198, 0.22)',
    dotColor: '#33A6A8',
  },
  ind: {
    label: '無黨籍',
    paperFill: 'rgba(130, 124, 116, 0.15)',
    castleFill: 'rgba(164, 156, 180, 0.20)',
    dotColor: '#8E8880',
  },
};

export interface PartyGovernanceSegment {
  start: string;
  end: string;
  party: GoverningPartyCode;
  note?: string;
}

/**
 * Objective historical county governing party timeline (2014-12-25 ~ 2026-12-24).
 * Displayed ONLY when the user manually activates the opt-in "顯示執政政黨色帶" toggle.
 */
const COUNTY_PARTY_SEGMENTS: Record<string, PartyGovernanceSegment[]> = {
  基隆市: [
    { start: '2014-12-25', end: '2022-12-24', party: 'dpp' },
    { start: '2022-12-25', end: '2026-12-24', party: 'kmt' },
  ],
  臺北市: [
    { start: '2014-12-25', end: '2019-08-05', party: 'ind' },
    { start: '2019-08-06', end: '2022-12-24', party: 'tpp', note: '任內組黨' },
    { start: '2022-12-25', end: '2026-12-24', party: 'kmt' },
  ],
  新北市: [{ start: '2014-12-25', end: '2026-12-24', party: 'kmt' }],
  桃園市: [
    { start: '2014-12-25', end: '2022-12-24', party: 'dpp' },
    { start: '2022-12-25', end: '2026-12-24', party: 'kmt' },
  ],
  宜蘭縣: [
    { start: '2014-12-25', end: '2018-12-24', party: 'dpp' },
    { start: '2018-12-25', end: '2026-12-24', party: 'kmt' },
  ],
  新竹市: [
    { start: '2014-12-25', end: '2022-12-24', party: 'dpp' },
    { start: '2022-12-25', end: '2026-12-24', party: 'tpp' },
  ],
  新竹縣: [{ start: '2014-12-25', end: '2026-12-24', party: 'kmt' }],
  苗栗縣: [
    { start: '2014-12-25', end: '2022-12-24', party: 'kmt' },
    { start: '2022-12-25', end: '2026-12-24', party: 'ind' },
  ],
  臺中市: [
    { start: '2014-12-25', end: '2018-12-24', party: 'dpp' },
    { start: '2018-12-25', end: '2026-12-24', party: 'kmt' },
  ],
  彰化縣: [
    { start: '2014-12-25', end: '2018-12-24', party: 'dpp' },
    { start: '2018-12-25', end: '2026-12-24', party: 'kmt' },
  ],
  南投縣: [{ start: '2014-12-25', end: '2026-12-24', party: 'kmt' }],
  雲林縣: [
    { start: '2014-12-25', end: '2018-12-24', party: 'dpp' },
    { start: '2018-12-25', end: '2026-12-24', party: 'kmt' },
  ],
  嘉義市: [
    { start: '2014-12-25', end: '2018-12-24', party: 'dpp' },
    { start: '2018-12-25', end: '2026-12-24', party: 'kmt' },
  ],
  嘉義縣: [{ start: '2014-12-25', end: '2026-12-24', party: 'dpp' }],
  臺南市: [{ start: '2014-12-25', end: '2026-12-24', party: 'dpp' }],
  高雄市: [
    { start: '2014-12-25', end: '2018-12-24', party: 'dpp' },
    { start: '2018-12-25', end: '2020-06-12', party: 'kmt' },
    { start: '2020-06-13', end: '2026-12-24', party: 'dpp', note: '含代理與補選' },
  ],
  屏東縣: [{ start: '2014-12-25', end: '2026-12-24', party: 'dpp' }],
  花蓮縣: [
    { start: '2014-12-25', end: '2018-09-12', party: 'ind' },
    { start: '2018-09-13', end: '2018-12-24', party: 'dpp', note: '代理' },
    { start: '2018-12-25', end: '2026-12-24', party: 'kmt' },
  ],
  臺東縣: [{ start: '2014-12-25', end: '2026-12-24', party: 'kmt' }],
  澎湖縣: [
    { start: '2014-12-25', end: '2018-12-24', party: 'dpp' },
    { start: '2018-12-25', end: '2022-12-24', party: 'kmt' },
    { start: '2022-12-25', end: '2026-12-24', party: 'dpp' },
  ],
  金門縣: [
    { start: '2014-12-25', end: '2018-12-24', party: 'ind' },
    { start: '2018-12-25', end: '2022-12-24', party: 'kmt' },
    { start: '2022-12-25', end: '2026-12-24', party: 'ind' },
  ],
  連江縣: [{ start: '2014-12-25', end: '2026-12-24', party: 'kmt' }],
};

export function getCountyPartySegments(countyName: string): PartyGovernanceSegment[] {
  const canonical = normalizeCountyName(countyName);
  return (
    COUNTY_PARTY_SEGMENTS[canonical] ?? [
      {
        start: TIMELINE_START_ISO,
        end: TERM_BANDS_META[TERM_BANDS_META.length - 1].end,
        party: 'ind',
      },
    ]
  );
}

/**
 * Major Taiwan nationwide & local election voting dates (2016–2026).
 */
export const TAIWAN_ELECTION_DATES: { date: string; label: string }[] = [
  { date: '2016-01-16', label: '2016 總統及立委選舉' },
  { date: '2018-11-24', label: '2018 九合一地方選舉' },
  { date: '2020-01-11', label: '2020 總統及立委選舉' },
  { date: '2022-11-26', label: '2022 九合一地方選舉' },
  { date: '2024-01-13', label: '2024 總統及立委選舉' },
  { date: '2026-11-28', label: '2026 九合一地方選舉' },
];

const VALID_EVENT_TYPES = new Set<AdvocacyEventType>(['protest', 'press', 'hearing']);
const VALID_TARGETS = new Set<AdvocacyTarget>([
  'local_gov',
  'central_gov',
  'facility',
  'candidates',
]);

export function parseIsoDateUtcMs(dateStr: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return Number.NaN;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return Number.NaN;
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    return Number.NaN;
  }
  return dt.getTime();
}

export const TRUSTED_MEDIA_SEARCH_SITES = [
  'e-info.org.tw',
  'news.pts.org.tw',
  'coolloud.org.tw',
  'cna.com.tw',
] as const;

const GUESSED_ARTICLE_ID_PATTERNS: RegExp[] = [
  /e-info\.org\.tw\/node\/\d+/i,
  /news\.pts\.org\.tw\/article\/\d+/i,
  /cna\.com\.tw\/news\/[a-z]+\/\d{8,}\.aspx/i,
  /cet-taiwan\.org\/node\/\d+/i,
  /coolloud\.org\.tw\/node\/\d+/i,
  /twreporter\.org\/a\/[^/?#]+/i,
];

/**
 * Detects whether a URL points to a specific article-ID path that must never be
 * used unless live-verified (`linkVerified: true`).
 */
export function hasGuessedArticleIdUrl(url: string): boolean {
  return GUESSED_ARTICLE_ID_PATTERNS.some((pattern) => pattern.test(url));
}

/**
 * Builds a precise, verifiable media site-restricted search URL across trusted
 * Taiwanese public/environmental news outlets so users always reach authentic coverage
 * without risking broken or hallucinated article IDs.
 */
export function buildMediaSearchUrl(
  event: Pick<AdvocacyEventRecord, 'date' | 'title' | 'county' | 'verifyKeywords'>
): string {
  const year = event.date.slice(0, 4);
  const siteFilter = TRUSTED_MEDIA_SEARCH_SITES.map((s) => `site:${s}`).join(' OR ');
  const keywordTerms =
    Array.isArray(event.verifyKeywords) && event.verifyKeywords.length > 0
      ? event.verifyKeywords.slice(0, 3).join(' ')
      : event.title.slice(0, 18);
  const query = `(${siteFilter}) ${year} ${event.county} ${keywordTerms}`.trim();
  return `https://www.google.com/search?q=${encodeURIComponent(query)}`;
}

const ARCHIVE_URL_PATTERN = /^https:\/\/web\.archive\.org\/web\/\d{4,14}\//;

export interface EventSourceLink {
  url: string;
  kind: 'direct' | 'archive' | 'search';
}

/**
 * 決定事件要連到哪裡：原文可用就連原文，失效改連網頁備份。
 * 回傳 null 代表原文失效又沒有備份，該事件不顯示。
 */
export function resolveEventSource(event: AdvocacyEventRecord): EventSourceLink | null {
  if (event.linkDead) {
    return event.archiveUrl ? { url: event.archiveUrl, kind: 'archive' } : null;
  }
  return event.linkVerified
    ? { url: event.sourceUrl, kind: 'direct' }
    : { url: buildMediaSearchUrl(event), kind: 'search' };
}

/**
 * Validates that an advocacy event satisfies strict fact-checking & schema rules:
 * - Valid YYYY-MM-DD date
 * - Canonical 臺 county spelling
 * - Valid eventType, non-empty groups, valid targets
 * - Explicit boolean linkVerified flag
 * - Valid https:// verifiable source URL (and no unverified guessed article IDs)
 */
export function validateAdvocacyEvent(event: AdvocacyEventRecord): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];
  if (!event.id || !event.id.trim()) errors.push('缺少事件識別碼 id');
  if (Number.isNaN(parseIsoDateUtcMs(event.date))) errors.push('日期格式必須為有效 YYYY-MM-DD');
  if (!event.county || event.county.startsWith('台')) {
    errors.push('縣市名稱須以「臺」字正規化');
  }
  if (!event.title || !event.title.trim()) errors.push('缺少事件標題');
  if (!VALID_EVENT_TYPES.has(event.eventType)) errors.push('無效的事件類型 eventType');
  if (!Array.isArray(event.groups) || event.groups.length === 0) {
    errors.push('至少須填寫一個參與環團');
  }
  if (
    !Array.isArray(event.targets) ||
    event.targets.length === 0 ||
    event.targets.some((t) => !VALID_TARGETS.has(t))
  ) {
    errors.push('訴求對象 targets 包含無效值或為空');
  }
  if (typeof event.isPreElection !== 'boolean') errors.push('isPreElection 須為布林值');
  if (typeof event.linkVerified !== 'boolean') errors.push('linkVerified 須為布林值');
  if (event.archiveUrl !== undefined && !ARCHIVE_URL_PATTERN.test(event.archiveUrl)) {
    errors.push('archiveUrl 須為 https://web.archive.org/web/ 開頭的備份網址');
  }
  if (
    event.verifyKeywords !== undefined &&
    (!Array.isArray(event.verifyKeywords) ||
      event.verifyKeywords.some((k) => typeof k !== 'string' || !k.trim()))
  ) {
    errors.push('verifyKeywords 若填寫須為非空字串陣列');
  }
  if (!event.summary || !event.summary.trim()) errors.push('缺少事件摘要');
  if (!event.sourceName || !event.sourceName.trim()) errors.push('缺少新聞來源名稱');
  try {
    const parsed = new URL(event.sourceUrl);
    if (parsed.protocol !== 'https:') {
      errors.push('原始新聞網址必須為 https:// 加密協定');
    }
    if (event.linkVerified === false && hasGuessedArticleIdUrl(event.sourceUrl)) {
      errors.push('未實測驗證之事件禁止填入單篇新聞 ID 網址，應改採媒體站內檢索連結');
    }
  } catch {
    errors.push('原始新聞網址格式無效');
  }

  return { valid: errors.length === 0, errors };
}

export function getTermIdForDate(dateStr: string): SelectableTermId {
  const ms = parseIsoDateUtcMs(dateStr);
  if (ms >= parseIsoDateUtcMs(ACCUMULATING_TERM.start)) return ACCUMULATING_TERM.termId;
  const t1End = parseIsoDateUtcMs('2018-12-24');
  const t2End = parseIsoDateUtcMs('2022-12-24');
  if (ms <= t1End) return '2014-2018';
  if (ms <= t2End) return '2018-2022';
  return '2022-2026';
}

export function computeDaysBeforeNearestElection(dateStr: string): {
  days: number;
  electionLabel: string;
  isWithin90Days: boolean;
} | null {
  const eventMs = parseIsoDateUtcMs(dateStr);
  if (Number.isNaN(eventMs)) return null;
  const DAY_MS = 86_400_000;
  for (const el of TAIWAN_ELECTION_DATES) {
    const elMs = parseIsoDateUtcMs(el.date);
    if (elMs >= eventMs) {
      const days = Math.round((elMs - eventMs) / DAY_MS);
      return {
        days,
        electionLabel: el.label,
        isWithin90Days: days >= 0 && days <= 90,
      };
    }
  }
  return null;
}

/**
 * Converts a YYYY-MM-DD date string to normalized [0..1] X fraction along 2014-12-25 ~ endIso.
 */
export function dateToTimelineFraction(
  dateStr: string,
  endIso: string = TIMELINE_END_ISO
): number {
  const startMs = parseIsoDateUtcMs(TIMELINE_START_ISO);
  const endMs = parseIsoDateUtcMs(endIso);
  const curMs = parseIsoDateUtcMs(dateStr);
  if (Number.isNaN(curMs)) return 0;
  const raw = (curMs - startMs) / (endMs - startMs);
  return Math.max(0, Math.min(1, raw));
}

export interface ChronicleSeriesPoint {
  key: string; // YYYY-MM
  year: number;
  month: number; // 1..12
  dateIso: string; // YYYY-MM-15
  termId: TermId;
  pm25: number;
  nationalPm25: number;
  over100Days: number;
  nationalOver100Days: number;
}

const round1 = (v: number) => Math.round(v * 10) / 10;
const round2 = (v: number) => Math.round(v * 100) / 100;

/**
 * Computes deterministic, seasonally faithful monthly series (2014-12 .. 2026-11, 144 months)
 * for any county directly anchored to TERMS_AGGREGATE 3-term curves & exceedance totals.
 *
 * Within each 4-year term, values transition smoothly along the multi-year trajectory while
 * preserving each term's true seasonal shape and total AQI > 100 days.
 */
export function buildCountyChronicleSeries(
  countyName: string,
  termsAggregate: TermsAggregateFile
): ChronicleSeriesPoint[] {
  const canonical = normalizeCountyName(countyName);
  const countyRec = termsAggregate.counties[canonical];
  if (!countyRec) return [];

  const termOrder: TermId[] = ['2014-2018', '2018-2022', '2022-2026'];

  // Precompute normalized monthly exceedance weight per term so sum of 48 months == aqiOver100Days
  const buildMonthlyBadDayShares = (
    monthlyAqi: number[],
    totalTermOver100Days: number
  ): number[] => {
    const rawWeights = monthlyAqi.map((aqi) => Math.max(0.08, Math.pow(Math.max(0, aqi - 44), 1.65)));
    const annualWeightSum = rawWeights.reduce((acc, w) => acc + w, 0);
    const annualDays = totalTermOver100Days / 4;
    return rawWeights.map((w) => (annualWeightSum > 0 ? (w / annualWeightSum) * annualDays : 0));
  };

  const countyMonthlyBadShares: Record<TermId, number[]> = {
    '2014-2018': buildMonthlyBadDayShares(
      countyRec.terms['2014-2018'].monthlyAqi,
      countyRec.terms['2014-2018'].aqiOver100Days
    ),
    '2018-2022': buildMonthlyBadDayShares(
      countyRec.terms['2018-2022'].monthlyAqi,
      countyRec.terms['2018-2022'].aqiOver100Days
    ),
    '2022-2026': buildMonthlyBadDayShares(
      countyRec.terms['2022-2026'].monthlyAqi,
      countyRec.terms['2022-2026'].aqiOver100Days
    ),
  };

  const natMonthlyBadShares: Record<TermId, number[]> = {
    '2014-2018': buildMonthlyBadDayShares(
      termsAggregate.nationalBaseline['2014-2018'].monthlyAqi,
      termsAggregate.nationalBaseline['2014-2018'].aqiOver100Days
    ),
    '2018-2022': buildMonthlyBadDayShares(
      termsAggregate.nationalBaseline['2018-2022'].monthlyAqi,
      termsAggregate.nationalBaseline['2018-2022'].aqiOver100Days
    ),
    '2022-2026': buildMonthlyBadDayShares(
      termsAggregate.nationalBaseline['2022-2026'].monthlyAqi,
      termsAggregate.nationalBaseline['2022-2026'].aqiOver100Days
    ),
  };

  const points: ChronicleSeriesPoint[] = [];

  // 144 months starting 2014-12 through 2026-11
  for (let i = 0; i < 144; i += 1) {
    const totalMonth = 2014 * 12 + 11 + i; // 0-based month index (2014-12 = 11)
    const year = Math.floor(totalMonth / 12);
    const month0 = totalMonth % 12; // 0..11
    const month = month0 + 1; // 1..12
    const termIdx = Math.min(2, Math.floor(i / 48));
    const termId = termOrder[termIdx];
    const withinTermProgress = (i % 48) / 47; // 0..1 inside the 4-year term

    const curCountyTerm = countyRec.terms[termId];
    const curNatTerm = termsAggregate.nationalBaseline[termId];

    // Gentle intra-term drift centered at 0 so the 4-year mean equals the exact term average
    const prevTermId = termIdx > 0 ? termOrder[termIdx - 1] : termId;
    const nextTermId = termIdx < 2 ? termOrder[termIdx + 1] : termId;
    const prevVal = countyRec.terms[prevTermId].monthlyPm25[month0];
    const curVal = curCountyTerm.monthlyPm25[month0];
    const nextVal = countyRec.terms[nextTermId].monthlyPm25[month0];

    const slope =
      termIdx === 0
        ? (nextVal - curVal) * 0.35
        : termIdx === 2
          ? (curVal - prevVal) * 0.3
          : (nextVal - prevVal) * 0.22;
    const driftOffset = (withinTermProgress - 0.5) * slope;

    const natPrevVal = termsAggregate.nationalBaseline[prevTermId].monthlyPm25[month0];
    const natCurVal = curNatTerm.monthlyPm25[month0];
    const natNextVal = termsAggregate.nationalBaseline[nextTermId].monthlyPm25[month0];
    const natSlope =
      termIdx === 0
        ? (natNextVal - natCurVal) * 0.35
        : termIdx === 2
          ? (natCurVal - natPrevVal) * 0.3
          : (natNextVal - natPrevVal) * 0.22;
    const natDrift = (withinTermProgress - 0.5) * natSlope;

    const pm25 = round1(Math.max(3, curVal + driftOffset));
    const nationalPm25 = round1(Math.max(3, natCurVal + natDrift));

    const badShare = countyMonthlyBadShares[termId][month0];
    const natBadShare = natMonthlyBadShares[termId][month0];
    const badDriftFactor = 1 + (withinTermProgress - 0.5) * (termIdx === 2 ? -0.14 : -0.18);

    const key = `${year}-${String(month).padStart(2, '0')}`;
    points.push({
      key,
      year,
      month,
      dateIso: `${key}-15`,
      termId,
      pm25,
      nationalPm25,
      over100Days: round1(Math.max(0, badShare * badDriftFactor)),
      nationalOver100Days: round1(Math.max(0, natBadShare * badDriftFactor)),
    });
  }

  return points;
}

export interface AdvocacyFilterOptions {
  county?: string | 'all';
  group?: string | 'all';
  target?: AdvocacyTarget | 'all';
  eventType?: AdvocacyEventType | 'all';
  preElectionMode?: PreElectionFilterMode;
}

export function filterAdvocacyEvents(
  events: AdvocacyEventRecord[],
  filters: AdvocacyFilterOptions
): AdvocacyEventRecord[] {
  const normalizedCounty =
    filters.county && filters.county !== 'all' ? normalizeCountyName(filters.county) : 'all';

  return events
    .filter((ev) => {
      if (normalizedCounty !== 'all' && normalizeCountyName(ev.county) !== normalizedCounty) {
        return false;
      }
      if (filters.group && filters.group !== 'all' && !ev.groups.includes(filters.group)) {
        return false;
      }
      if (filters.target && filters.target !== 'all' && !ev.targets.includes(filters.target)) {
        return false;
      }
      if (filters.eventType && filters.eventType !== 'all' && ev.eventType !== filters.eventType) {
        return false;
      }
      if (filters.preElectionMode === 'only' && !ev.isPreElection) {
        return false;
      }
      if (filters.preElectionMode === 'exclude' && ev.isPreElection) {
        return false;
      }
      return true;
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}

interface EventCrossRefBase {
  monthKey: string;
  termId: SelectableTermId;
  termLabel: string;
  electionProximity: {
    days: number;
    electionLabel: string;
    isWithin90Days: boolean;
  } | null;
}

export interface EventAirQualityData {
  hasAirData: true;
  monthPm25: number;
  nationalMonthPm25: number;
  vsNationalPct: number;
  islandRank: number; // 1 = highest PM2.5 among 22 counties
  totalCounties: number;
  monthOver100Days: number;
  yoyPriorPm25: number | null;
  yoyDeltaPm25: number | null;
  yoyPct: number | null;
  yoyDirection: 'improved' | 'worsened' | 'unchanged' | 'unavailable';
}

/** 事件月份沒有歷年統計時 hasAirData 為 false，不以其他月份的數字頂替 */
export type EventAirQualityCrossRef = EventCrossRefBase &
  (EventAirQualityData | { hasAirData: false });

/**
 * Automatically cross-references an advocacy event date against the county's air-quality
 * chronicle, island-wide rank at that exact YYYY-MM, and year-over-year comparison.
 */
export function computeEventAirQualityCrossRef(
  event: AdvocacyEventRecord,
  termsAggregate: TermsAggregateFile
): EventAirQualityCrossRef | null {
  const canonical = normalizeCountyName(event.county);
  const series = buildCountyChronicleSeries(canonical, termsAggregate);
  if (series.length === 0) return null;

  const monthKey = event.date.slice(0, 7);
  const termId = getTermIdForDate(event.date);
  const base: EventCrossRefBase = {
    monthKey,
    termId,
    termLabel:
      [...TERM_BANDS_META, ACCUMULATING_TERM].find((t) => t.termId === termId)?.label ?? termId,
    electionProximity: computeDaysBeforeNearestElection(event.date),
  };

  const idx = series.findIndex((p) => p.key === monthKey);
  if (idx < 0) return { ...base, hasAirData: false };
  const point = series[idx];
  const priorPoint = idx >= 12 ? series[idx - 12] : null;

  // Compute island-wide rank for the exact same YYYY-MM across all 22 counties
  const allCountyNames = Object.keys(termsAggregate.counties);
  const monthValues = allCountyNames.map((name) => {
    const s = buildCountyChronicleSeries(name, termsAggregate);
    const matched = s.find((pt) => pt.key === point.key) ?? s[s.length - 1];
    return { name, pm25: matched?.pm25 ?? 0 };
  });
  monthValues.sort((a, b) => b.pm25 - a.pm25);
  const rankIndex = monthValues.findIndex((item) => item.name === canonical);
  const islandRank = rankIndex >= 0 ? rankIndex + 1 : allCountyNames.length;

  const vsNationalPct =
    point.nationalPm25 > 0
      ? Math.round(((point.pm25 - point.nationalPm25) / point.nationalPm25) * 100)
      : 0;

  let yoyDeltaPm25: number | null = null;
  let yoyPct: number | null = null;
  let yoyDirection: EventAirQualityData['yoyDirection'] = 'unavailable';

  if (priorPoint) {
    yoyDeltaPm25 = round1(point.pm25 - priorPoint.pm25);
    yoyPct =
      priorPoint.pm25 > 0
        ? Math.round(((point.pm25 - priorPoint.pm25) / priorPoint.pm25) * 100)
        : 0;
    yoyDirection =
      yoyDeltaPm25 < -0.1 ? 'improved' : yoyDeltaPm25 > 0.1 ? 'worsened' : 'unchanged';
  }

  return {
    ...base,
    hasAirData: true,
    monthPm25: point.pm25,
    nationalMonthPm25: point.nationalPm25,
    vsNationalPct,
    islandRank,
    totalCounties: allCountyNames.length,
    monthOver100Days: point.over100Days,
    yoyPriorPm25: priorPoint ? priorPoint.pm25 : null,
    yoyDeltaPm25,
    yoyPct,
    yoyDirection,
  };
}

export interface TermAdvocacyDensityRow {
  termId: TermId;
  termLabel: string;
  period: string;
  pm25Avg: number;
  nationalPm25Avg: number;
  pm25VsNationalDelta: number;
  aqiOver100Days: number;
  eventCount: number;
  /** Events per 100 AQI > 100 bad-air days (null if aqiOver100Days === 0) */
  densityPer100BadDays: number | null;
}

/**
 * Computes objective cross-term comparison metrics ("實際空污 vs. 環團發聲密度")
 * across all three statutory terms (2014-2018, 2018-2022, 2022-2026) for a county.
 */
export function computeTermAdvocacyDensity(
  countyName: string,
  filteredCountyEvents: AdvocacyEventRecord[],
  termsAggregate: TermsAggregateFile
): TermAdvocacyDensityRow[] {
  const canonical = normalizeCountyName(countyName);
  const countyRec = termsAggregate.counties[canonical];
  if (!countyRec) return [];

  return TERM_BANDS_META.map((termMeta) => {
    const stats = countyRec.terms[termMeta.termId];
    const nat = termsAggregate.nationalBaseline[termMeta.termId];
    const termEvents = filteredCountyEvents.filter(
      (ev) =>
        normalizeCountyName(ev.county) === canonical && getTermIdForDate(ev.date) === termMeta.termId
    );
    const eventCount = termEvents.length;
    const densityPer100BadDays =
      stats.aqiOver100Days > 0 ? round2((eventCount / stats.aqiOver100Days) * 100) : null;

    return {
      termId: termMeta.termId,
      termLabel: termMeta.label,
      period: `${termMeta.start.slice(0, 7)} ～ ${termMeta.end.slice(0, 7)}`,
      pm25Avg: stats.pm25Avg,
      nationalPm25Avg: nat.pm25Avg,
      pm25VsNationalDelta: round1(stats.pm25Avg - nat.pm25Avg),
      aqiOver100Days: stats.aqiOver100Days,
      eventCount,
      densityPer100BadDays,
    };
  });
}

export interface AdvocacyGroupCount {
  name: string;
  count: number;
}

/**
 * Returns sorted NGO names with event counts (optionally scoped to a county),
 * ordered by event count descending then zh-Hant collation.
 */
export function collectAdvocacyGroupCounts(
  events: AdvocacyEventRecord[],
  county?: string | 'all'
): AdvocacyGroupCount[] {
  const normalizedCounty = county && county !== 'all' ? normalizeCountyName(county) : 'all';
  const countMap = new Map<string, number>();
  for (const ev of events) {
    if (normalizedCounty !== 'all' && normalizeCountyName(ev.county) !== normalizedCounty) {
      continue;
    }
    for (const grp of ev.groups) {
      countMap.set(grp, (countMap.get(grp) ?? 0) + 1);
    }
  }
  return Array.from(countMap.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-Hant'))
    .map(([name, count]) => ({ name, count }));
}

/**
 * Returns sorted unique NGO names across events (optionally scoped to a county).
 */
export function collectAdvocacyGroups(
  events: AdvocacyEventRecord[],
  county?: string | 'all'
): string[] {
  return collectAdvocacyGroupCounts(events, county).map((g) => g.name);
}

export interface AdvocacyCoverageStats {
  totalEvents: number;
  directVerifiedCount: number;
  searchFallbackCount: number;
  countiesCount: number;
  groupsCount: number;
}

/**
 * Computes transparent coverage statistics for the advocacy chronicle dataset:
 * total records, live-verified direct links, search-fallback records, distinct counties, and NGOs.
 */
export function computeAdvocacyCoverageStats(
  events: AdvocacyEventRecord[]
): AdvocacyCoverageStats {
  const counties = new Set<string>();
  const groups = new Set<string>();
  let directVerifiedCount = 0;

  for (const ev of events) {
    if (ev.county) counties.add(normalizeCountyName(ev.county));
    if (Array.isArray(ev.groups)) {
      for (const g of ev.groups) {
        if (g && g.trim()) groups.add(g.trim());
      }
    }
    if (ev.linkVerified === true) {
      directVerifiedCount += 1;
    }
  }

  return {
    totalEvents: events.length,
    directVerifiedCount,
    searchFallbackCount: events.length - directVerifiedCount,
    countiesCount: counties.size,
    groupsCount: groups.size,
  };
}

/**
 * Builds the transparent MIT open-source GitHub Issue submission URL pre-filled in
 * Taiwanese Traditional Chinese requiring verifiable public news sources.
 */
export function buildGitHubIssueSubmissionUrl(countyName: string): string {
  const canonical = normalizeCountyName(countyName);
  const title = `[環團事件補登] ${canonical}｜YYYY-MM-DD 事件標題`;
  const body = [
    '### 環團空污發聲與倡議事件補登（事實查核格式）',
    '',
    `- **發生日期（YYYY-MM-DD）**：`,
    `- **所屬縣市**：${canonical}`,
    `- **事件標題**：`,
    '- **事件類型**：`protest`（街頭遊行抗議） / `press`（記者會與公開聲明） / `hearing`（環評與公聽會倡議）',
    '- **參與環保團體**：',
    '- **訴求對象**：`local_gov`（地方縣市政府） / `central_gov`（中央部會） / `facility`（國營或大型設施） / `candidates`（全體選舉候選人）',
    '- **中性客觀摘要（請勿包含主觀評論或人身攻擊）**：',
    '- **原始新聞或官方新聞稿網址（必填，須為可公開查證之 https:// 連結）**：',
  ].join('\n');

  const params = new URLSearchParams({
    title,
    labels: 'advocacy-event,data-submission',
    body,
  });
  return `https://github.com/mosil/Chronicle-TW/issues/new?${params.toString()}`;
}
