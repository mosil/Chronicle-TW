/**
 * 分區天氣歸因（零瀏覽器相依、純函式；排程與前端共用）
 *
 * 1. 把官方預報原文逐子句綁到「原文點名」的空品區，沒點名的只留在全臺概況。
 * 2. 以四個背景測站判定全臺綜觀風型。
 * 3. 以縣市當小時實測核對預報；互相矛盾時不輸出成因。
 *
 * 只描述看得到的事實：不推論污染物由哪裡飄到哪裡，也不以單一背景測站推論其他區域。
 */

import {
  ALL_TAIWAN_COUNTIES,
  COUNTY_TO_MOENV_AREA,
  getMoenvAreaForCounty,
  MOENV_AIR_AREAS,
  MOENV_AREA_TO_COUNTIES,
  normalizeTaiwanCounty,
  type MoenvAirAreaName,
  type TaiwanCountyName,
} from './air-area-map';
import type { PollutantReading, ReadingMetricKey, StationType } from './types';
import { computeWindVectorMean, MIN_DIRECTIONAL_WIND_SPEED } from './wind';

/**
 * 判讀門檻。除 AQI 分級外皆為產品暫定值，只以 2026 年 12 月約 25 天的實測檢視過，
 * 尚未經其他季節驗證。
 */
export const ATTRIBUTION_THRESHOLDS = {
  /** AQI 高於此值才需要解釋成因（環境部「良好」上限，與地圖色階一致） */
  elevatedAqi: 50,
  /** AQI 高於此值為「對敏感族群不健康」，與「擴散良好」的預報矛盾 */
  unhealthyAqi: 100,
  /** 平均風速低於此值為弱風（m/s，暫定） */
  weakWindSpeed: 2.0,
  /** 平均風速達此值才可說「風幫忙吹散」（m/s，暫定） */
  dispersingWindSpeed: 3.0,
  /** 判斷當地累積所需的最少有效風速測站數（暫定） */
  minLocalWindStations: 2,
  /** 判斷綜觀風型所需的最少背景測站數（暫定） */
  minAnchorStations: 3,
  /** 判斷綜觀風型所需的風向一致度 R（暫定） */
  minAnchorConsistency: 0.7,
  /** 上風區細懸浮微粒偏高門檻（µg/m³，暫定） */
  upwindElevatedPm25: 20,
} as const;

export type WeatherSignalKind =
  | 'external'
  | 'accumulation'
  | 'dispersed'
  | 'surface_dust'
  | 'ozone'
  | 'fog';

export interface WeatherSignal {
  kind: WeatherSignalKind;
  source: 'forecast' | 'observed';
  /** 原文帶有「可能、微量、稍」等保留語氣 */
  hedged: boolean;
  /** 該子句原文；observed 為空字串 */
  sourceText: string;
  /** 限定縣市（例：彰化以南沿海）；省略代表整個空品區 */
  counties?: string[];
}

export interface ParsedForecast {
  /** 未點名地區的敘述，只供全臺概況使用，不得套到任何空品區 */
  national: WeatherSignal[];
  byArea: Partial<Record<MoenvAirAreaName, WeatherSignal[]>>;
}

export type SynopticWindType =
  | 'northeasterly'
  | 'easterly'
  | 'southwesterly'
  | 'weak'
  | 'unclear';

export interface SynopticWindSummary {
  type: SynopticWindType;
  /** 合成風向（0–359）；沒有代表性時為 null，不得當成 0° 北風 */
  direction: number | null;
  /** 風向一致度 R（0–1）；有效測站不足時為 null */
  consistency: number | null;
  /** 實際納入判斷的背景測站 */
  anchorStations: string[];
}

export interface RegionalAttribution {
  area: MoenvAirAreaName | null;
  /** 適用於該縣市的天氣訊號（已套用縣市限定與矛盾排除） */
  signals: WeatherSignal[];
  national: WeatherSignal[];
  /**
   * match：預報與實測可比對且未見矛盾（不代表成因已獲證實）；
   * conflict：預報與實測矛盾；insufficient：缺 AQI、缺風速或沒有可比對的預報。
   */
  check: 'match' | 'conflict' | 'insufficient';
  /** 給分頁二看的白話依據 */
  basis: string[];
}

// ---------------------------------------------------------------------------
// 地區名詞
// ---------------------------------------------------------------------------

const areas = (...names: MoenvAirAreaName[]): TaiwanCountyName[] =>
  names.flatMap((name) => [...MOENV_AREA_TO_COUNTIES[name]]);

/**
 * 原文地區名詞 → 縣市。以縣市為最小單位，才能表達「彰化以南沿海」這類跨區範圍。
 *
 * 判斷依據：
 * - 中南部、西半部、東半部、離島：依任務 001 裁決。
 * - 南部＝雲嘉南＋高屏：環境部用語中「中南部」等於中部＋雲嘉南＋高屏，扣除中部即為南部。
 * - 東北部＝宜蘭、東南部＝臺東：依氣象署分區慣例；須先於「北部」「南部」比對，避免誤中。
 * - 東部＝花東：原文另以「宜蘭」單獨點名，不擅自把宜蘭納入。
 * - 桃竹苗：桃園屬北部空品區，因此跨兩區。
 */
const AREA_TERMS: Record<string, readonly TaiwanCountyName[]> = {
  北部: areas('北部'),
  北臺灣: areas('北部'),
  大臺北: ['基隆市', '臺北市', '新北市'],
  北北基: ['基隆市', '臺北市', '新北市'],
  基北北桃: areas('北部'),
  北海岸: ['基隆市', '新北市'],
  中北部: areas('北部', '竹苗', '中部'),
  西北部: areas('北部', '竹苗'),
  桃竹苗: ['桃園市', ...areas('竹苗')],
  竹苗: areas('竹苗'),
  中部: areas('中部'),
  中臺灣: areas('中部'),
  中彰投: areas('中部'),
  中南部: areas('中部', '雲嘉南', '高屏'),
  雲嘉南: areas('雲嘉南'),
  雲嘉: ['雲林縣', '嘉義市', '嘉義縣'],
  嘉南: ['嘉義市', '嘉義縣', '臺南市'],
  南部: areas('雲嘉南', '高屏'),
  南臺灣: areas('雲嘉南', '高屏'),
  西南部: areas('雲嘉南', '高屏'),
  高屏: areas('高屏'),
  恆春: ['屏東縣'],
  西半部: areas('北部', '竹苗', '中部', '雲嘉南', '高屏'),
  西部: areas('北部', '竹苗', '中部', '雲嘉南', '高屏'),
  東半部: areas('宜蘭', '花東'),
  宜花東: areas('宜蘭', '花東'),
  東北部: areas('宜蘭'),
  東部: areas('花東'),
  東臺灣: areas('花東'),
  東南部: ['臺東縣'],
  花東: areas('花東'),
  離島: areas('馬祖', '金門', '澎湖'),
  外島: areas('馬祖', '金門'),
  金馬: areas('馬祖', '金門'),
  本島: areas('北部', '竹苗', '中部', '雲嘉南', '高屏', '宜蘭', '花東'),
  濁水溪: ['彰化縣', '雲林縣'],
  卑南溪: ['臺東縣'],
  馬公: ['澎湖縣'],
  馬祖: ['連江縣'],
  新竹: ['新竹市', '新竹縣'],
  嘉義: ['嘉義市', '嘉義縣'],
};
for (const county of ALL_TAIWAN_COUNTIES) {
  AREA_TERMS[county] = [county];
  // 新竹、嘉義的市與縣同名，簡稱已在上方對應到兩者
  AREA_TERMS[county.slice(0, 2)] ??= [county];
}

/** 西部縣市由北到南，用於「彰化以南」「臺中以北」 */
const WEST_NORTH_TO_SOUTH: readonly TaiwanCountyName[] = areas(
  '北部',
  '竹苗',
  '中部',
  '雲嘉南',
  '高屏'
);
/** 沒有海岸線的縣市，原文限定「沿海」時排除 */
const LANDLOCKED = new Set<TaiwanCountyName>(['臺北市', '南投縣', '嘉義市']);

const TERM_PATTERN = Object.keys(AREA_TERMS)
  .sort((a, b) => b.length - a.length)
  .join('|');
const AREA_MENTION_RE = new RegExp(
  // 「本島北部」是點名北部，不是點名整個本島
  `(?<term>(?!本島的?(?:${TERM_PATTERN}))(?:${TERM_PATTERN}))(?:縣市|縣|市|空品區|地區|一帶)?(?<bound>以南|以北)?(?:地區)?` +
    `(?<coast>沿海|沿岸|濱海)?(?!近海|外海|海面|海域|海峽)`,
  'g'
);
const FOREIGN_REGION_RE =
  /(?:中國|大陸|日本|韓國|蒙古|越南|菲律賓)(?:的)?(?:東北|西北|東南|西南|中北|中南|北|中|南|東|西)(?:半)?部/g;
// 「臺灣北部」是點名北部，不是點名全臺
const WHOLE_TAIWAN_RE = new RegExp(`全[臺國]|臺灣(?!的?(?:${TERM_PATTERN})|海峽)`);
const EXCEPT_AREA_RE = /(?<![排解清])除[^，]*(?<!境)外/;
const REMAINING_AREA_RE = /其[他餘](?:地區|縣市|空品區)|各地/;

export interface AreaMention {
  counties: readonly TaiwanCountyName[];
  /** 涵蓋的空品區數，越小代表點名越明確 */
  areaCount: number;
}

/** 只供比對用的正規化文字；外國地區以符號取代，避免誤認成境內地區。 */
function normalizeForMatch(text: string): string {
  return text.replace(/台/g, '臺').replace(FOREIGN_REGION_RE, '＊');
}

/** 找出子句點名的境內地區，以及是否點名全臺。 */
export function parseAreaMentions(text: string): {
  mentions: AreaMention[];
  wholeTaiwan: boolean;
} {
  return findAreaMentions(normalizeForMatch(text));
}

/** 兩個地區名詞之間只有「至、到」時視為連續範圍；日期的「至」不會緊鄰兩個地區名詞 */
const RANGE_CONNECTOR_RE = /^[至到]$/;

/** 傳入已正規化的文字。 */
function findAreaMentions(normalized: string): {
  mentions: AreaMention[];
  wholeTaiwan: boolean;
} {
  const wholeTaiwan = WHOLE_TAIWAN_RE.test(normalized);
  // 「除中南部外」點名的是排除的地區，不推測其餘範圍
  if (EXCEPT_AREA_RE.test(normalized)) return { mentions: [], wholeTaiwan };

  const found: Array<{ counties: readonly TaiwanCountyName[]; coast: boolean; end: number }> = [];
  for (const match of normalized.matchAll(AREA_MENTION_RE)) {
    const { term, bound, coast } = match.groups!;
    const end = match.index + match[0].length;
    let counties = AREA_TERMS[term];
    const west = counties.filter((c) => WEST_NORTH_TO_SOUTH.includes(c));
    if (bound && west.length > 0) {
      counties =
        bound === '以南'
          ? WEST_NORTH_TO_SOUTH.slice(WEST_NORTH_TO_SOUTH.indexOf(west[0]))
          : WEST_NORTH_TO_SOUTH.slice(0, WEST_NORTH_TO_SOUTH.indexOf(west[west.length - 1]) + 1);
    }

    // 「彰化至臺南沿海」：西部由北到南（或反向）補上中間縣市，「沿海」限定整個範圍
    const previous = found.at(-1);
    if (previous && RANGE_CONNECTOR_RE.test(normalized.slice(previous.end, match.index))) {
      const indexes = [...previous.counties, ...counties].map((c) =>
        WEST_NORTH_TO_SOUTH.indexOf(c)
      );
      if (!indexes.includes(-1)) {
        // 南投縣不在沿線上，兩端有點名（例：北部至中部）才納入
        const endpoints = [...previous.counties, ...counties];
        previous.counties = WEST_NORTH_TO_SOUTH.slice(
          Math.min(...indexes),
          Math.max(...indexes) + 1
        ).filter((c) => c !== '南投縣' || endpoints.includes(c));
        previous.coast ||= Boolean(coast);
        previous.end = end;
        continue;
      }
    }
    found.push({ counties, coast: Boolean(coast), end });
  }

  const mentions = found.flatMap((item): AreaMention[] => {
    const counties = item.coast ? item.counties.filter((c) => !LANDLOCKED.has(c)) : item.counties;
    if (counties.length === 0) return [];
    return [{ counties, areaCount: new Set(counties.map((c) => COUNTY_TO_MOENV_AREA[c])).size }];
  });
  return { mentions, wholeTaiwan };
}

// ---------------------------------------------------------------------------
// 預報原文解析
// ---------------------------------------------------------------------------

const LEVEL =
  '(?:良好|普通|橘色(?:提醒)?|紅色(?:警示)?|紫色(?:警示)?|棕色|褐色|對敏感族群不健康|對所有族群不健康|不健康)';
const LEVELS = `${LEVEL}(?:[至到或、~]${LEVEL})*`;
/** 等級用語須有引號、「等級」，或前面是空氣品質／空品區；「擴散條件多為良好」不是等級 */
const LEVEL_PHRASE_RE = new RegExp(
  `[「『“"]${LEVELS}[」』”"]\\s*(?:等級)?|${LEVELS}\\s*等級` +
    `|(?<=(?:空氣品質|空品區?)[^，擴]{0,6})${LEVELS}`,
  'g'
);
const LARGE_SCALE_SUBJECT_RE =
  /環境風場|東北風|東北季風|偏東風|西南風|西南氣流|偏北風|偏南風|季風|冷氣團|寒流|鋒面|高壓|低壓|颱風/;
/** 「受偏東風影響」省略的主詞仍是前面點名的地區，不算大尺度天氣當主詞 */
const AFFECTED_BY_RE = /受[^，]*?影響/g;
/** 「另有…」另起一件事，不沿用前面點名的地區 */
const NEW_TOPIC_RE = /^(?:且|並|而)?另有/;
const TERRAIN_WORD_RE = /迎風面|迎風側|背風側|背風面|下風處|下風側|上風處|上風側/;
/** 「（某區）位於背風側」是敘述語，沿用前面點名的地區；「背風側…」當主詞時則否 */
const TERRAIN_PREDICATE_RE = /(?:位於|處於|位處|屬於?|為)(?:迎風|背風|下風|上風)/;
const HEDGE_RE = /可能|恐|微量|輕微|稍|略|局部|零星|短時間|不排除|有機會/;

const DOUBLE_NEGATION_RE =
  /(?:未|不|無|沒有)(?:見|有|明顯|顯著)*(?:減弱|趨緩|減緩|緩解|減少|減輕|結束|解除)/g;
const NOT_GOOD_RE =
  /(?:不|欠|未|沒有|無)(?:甚|太|夠|見|有|明顯|顯著)*(?:佳|良好|良|理想|好轉|轉好|好|改善|順暢)/g;

const EXTERNAL = '(?:境外|沙塵(?:移入|南下|影響|挾帶|抵達)|挾帶沙塵|(?<!陰)霾)';
const EXTERNAL_RE = new RegExp(EXTERNAL);
const EXTERNAL_NEGATED_RE = new RegExp(
  `(?:無(?!風)|沒有|未(?!來)|不受|不致|不會|解除|結束)[^，]{0,8}${EXTERNAL}` +
    `|(?:境外|沙塵|霾)[^，]*(?:減弱|趨緩|減緩|緩解|減少|減輕|降低|解除|結束|離開|遠離|消散|停止|不明顯|有限|機率(?:低|不高)|無[^，]{0,4}影響|未(?!來)|不影響|不會|不致|不再|不易)` +
    `|(?:境外|沙塵|霾)[^，]*影響[^，]{0,4}(?:不大|輕微|甚微)`
);

const DECLINE_RE = /減弱|趨緩|減緩|緩解|解除|結束|消散/;
/** 「惟影響有限」只限定境外影響的程度，不撤回累積等其他訊號 */
const LIMITED_IMPACT_RE = /有限|不大|輕微|甚微|不明顯|不顯著|無[^，]{0,4}影響/;
/** 後句另有主詞時，減弱或有限說的是別件事（例：午後降雨趨緩） */
const OTHER_SUBJECT_RE =
  /雨|溫|風|雲|水氣|濕度|日照|鋒面|高壓|低壓|冷氣團|寒流|氣流|環流|能見度/;
/** 後句寫明是哪一類減弱時，只撤回那一類 */
const KIND_SUBJECTS: ReadonlyArray<[WeatherSignalKind, RegExp]> = [
  ['external', /境外|沙塵|霾/],
  ['accumulation', /累積|滯留|堆積|蓄積|聚集|積聚|擴散/],
  ['surface_dust', /揚塵/],
  ['ozone', /臭氧|O3|光化/],
  ['fog', /霧/],
];

/** 比較「擴散」之後好、壞用詞何者在後，可處理「由差轉佳」「由佳轉差」。 */
function detectDispersion(masked: string): 'good' | 'bad' | null {
  if (/不利(?:於)?[^，]{0,6}擴散|(?:不易|難以|不容易)[^，]{0,6}(?:擴散|散開|散去)/.test(masked)) {
    return 'bad';
  }
  if (/利於?[^，]{0,6}擴散/.test(masked)) return 'good';
  const after = /擴散(.{0,14})/.exec(masked)?.[1];
  if (after === undefined) return null;
  if (/^(?:條件|能力|情形)?(?:較|稍|偏|轉|減)*(?:弱|不易)/.test(after)) return 'bad';
  const lastIndex = (re: RegExp) => Array.from(after.matchAll(re)).at(-1)?.index ?? -1;
  const good = lastIndex(/佳|好|改善|順暢|有利/g);
  const bad = lastIndex(/差|不利|受限/g);
  if (good < 0 && bad < 0) return null;
  return good > bad ? 'good' : 'bad';
}

const ACCUMULATE = '(?:累積|滯留|堆積|蓄積|聚集|積聚)';
const ACCUMULATION_NEGATED_RE = new RegExp(
  `(?:不易|不容易|不致|不會|不利|無|未(?!來)|沒有|避免|減少|降低)[^，]{0,6}${ACCUMULATE}` +
    `|${ACCUMULATE}[^，]{0,6}(?:減弱|趨緩|減緩|緩解|減少|減輕|改善|解除|結束|消散)`
);

function detectAccumulation(masked: string): boolean {
  if (ACCUMULATION_NEGATED_RE.test(masked)) return false;
  const ozoneOnly = /臭氧[^，]{0,4}累積/.test(masked) && !/污染物/.test(masked);
  return (
    (!ozoneOnly && /(?<!雨量)累積(?!雨量|降雨)/.test(masked)) ||
    /污染物?[^，]{0,6}(?:滯留|堆積|蓄積|聚集|積聚)/.test(masked)
  );
}

const OZONE_RE = /臭氧|O3/;

/** 有提到臭氧時以臭氧的敘述為準；只寫光化作用時才以光化作用判斷。 */
function detectOzone(masked: string): boolean {
  if (OZONE_RE.test(masked)) {
    return (
      /(?:臭氧|O3)[^，]{0,8}(?:上升|升高|偏高|增加|生成|累積)/.test(masked) &&
      !/(?:臭氧|O3)[^，]{0,8}(?:不易|不容易|不致|不會|未(?!來)|無|沒有|下降|降低|偏低|減弱|減少|趨緩|差)/.test(
        masked
      )
    );
  }
  return (
    /光化(?:作用|反應)/.test(masked) &&
    !/光化[^，]{0,8}(?:不易|不致|不明顯|有限|降低|減弱|減少|趨緩|差)/.test(masked)
  );
}

/** 傳入已正規化的子句。 */
function detectSignalKinds(text: string): WeatherSignalKind[] {
  const masked = text
    .replace(LEVEL_PHRASE_RE, '')
    .replace(DOUBLE_NEGATION_RE, '持續')
    .replace(NOT_GOOD_RE, '差');
  const kinds: WeatherSignalKind[] = [];

  if (EXTERNAL_RE.test(masked) && !EXTERNAL_NEGATED_RE.test(masked)) kinds.push('external');
  const dispersion = detectDispersion(masked);
  if (dispersion === 'bad' || detectAccumulation(masked)) kinds.push('accumulation');
  if (dispersion === 'good') kinds.push('dispersed');
  if (
    /揚塵/.test(masked) &&
    !/(?:無|未(?!來)|不致|不會|不易|沒有)[^，]{0,8}揚塵|揚塵[^，]*(?:減弱|趨緩|減緩|緩解|減少|減輕|改善|結束|解除|機率(?:低|不高))/.test(
      masked
    )
  ) {
    kinds.push('surface_dust');
  }
  if (detectOzone(masked)) kinds.push('ozone');
  if (
    /(?<!煙)霧(?!霾)|低雲/.test(masked) &&
    !/(?:無|未(?!來)|沒有)[^，]{0,4}霧|霧[^，]{0,6}(?:消散|散去|減弱|結束|解除)/.test(masked)
  ) {
    kinds.push('fog');
  }
  return kinds;
}

interface Clause {
  /** 原文 */
  raw: string;
  /** 正規化後的比對用文字 */
  text: string;
}

/** 同一子句以頓號或「而、且、及」並列兩個地區各自的敘述時再拆開，避免互相污染。 */
function splitParallelStatements(raw: string): Clause[] {
  for (const { index } of raw.matchAll(/[、而且及]/g)) {
    const left = { raw: raw.slice(0, index), text: normalizeForMatch(raw.slice(0, index)) };
    const right = raw.slice(index + 1);
    const rightText = normalizeForMatch(right);
    if (
      detectSignalKinds(left.text).length > 0 &&
      detectSignalKinds(rightText).length > 0 &&
      findAreaMentions(rightText).mentions.length > 0
    ) {
      return [left, ...splitParallelStatements(right)];
    }
  }
  return [{ raw, text: normalizeForMatch(raw) }];
}

function addSignal(list: WeatherSignal[], signal: WeatherSignal, area?: MoenvAirAreaName): void {
  const same = list.filter((s) => s.kind === signal.kind);
  if (!area) {
    if (same.length === 0) list.push(signal);
    return;
  }
  // 同區同類保留較早的原文；較晚的敘述涵蓋更多縣市時，只補上尚未涵蓋的縣市
  const all = MOENV_AREA_TO_COUNTIES[area] as readonly string[];
  const covered = new Set(same.flatMap((s) => s.counties ?? all));
  const remaining = (signal.counties ?? all).filter((c) => !covered.has(c));
  if (remaining.length === 0) return;
  const { counties: _counties, ...rest } = signal;
  void _counties;
  list.push(remaining.length === all.length ? rest : { ...rest, counties: remaining });
}

/**
 * 解析單日預報原文（請先以 `splitForecastContentByDate()` 取出當日敘述）。
 * 訊號只綁到原文點名的地區；沒點名者一律只進 `national`。
 */
export function parseForecastSignals(dayText: string): ParsedForecast {
  const national: WeatherSignal[] = [];
  const byArea: ParsedForecast['byArea'] = {};
  type Scope = ReadonlySet<TaiwanCountyName> | null;
  let collected: Array<{ signal: WeatherSignal; scope: Scope }> = [];

  for (const segment of (dayText || '').split(/[。；;！!\n]/)) {
    let scope: Scope = null;
    const segmentStart = collected.length;
    /** 前一個子句的訊號起點，供「…影響，但逐漸減弱」撤回 */
    let previousStart = collected.length;

    const clauses = segment
      .split(/，|,(?!\d)|(?=惟)|(?<!不)(?=但)/)
      .map((clause) => clause.trim())
      .filter(Boolean)
      .flatMap(splitParallelStatements);
    for (const [index, { raw, text }] of clauses.entries()) {
      const { mentions, wholeTaiwan } = findAreaMentions(text);
      const kinds = detectSignalKinds(text).filter(
        // 光化作用之後另外寫到臭氧時，以臭氧那一句的語氣與否定為準
        (kind) =>
          kind !== 'ozone' ||
          OZONE_RE.test(text) ||
          !clauses.slice(index + 1).some((later) => OZONE_RE.test(later.text))
      );

      if (mentions.length > 0) {
        // 等級播報點名的地區只說明等級，不得套到後面的成因
        const isLevelReport = kinds.length === 0 && text.search(LEVEL_PHRASE_RE) >= 0;
        scope = isLevelReport ? null : new Set(mentions.flatMap((m) => m.counties));
      } else if (
        wholeTaiwan ||
        EXCEPT_AREA_RE.test(text) ||
        REMAINING_AREA_RE.test(text) ||
        NEW_TOPIC_RE.test(text) ||
        LARGE_SCALE_SUBJECT_RE.test(text.replace(AFFECTED_BY_RE, '')) ||
        (TERRAIN_WORD_RE.test(text) && !TERRAIN_PREDICATE_RE.test(text))
      ) {
        scope = null;
      } else if (kinds.length === 0 && !OTHER_SUBJECT_RE.test(text)) {
        const currentScope = scope;
        if (DECLINE_RE.test(text.replace(DOUBLE_NEGATION_RE, ''))) {
          const named = KIND_SUBJECTS.filter(([, re]) => re.test(text)).map(([kind]) => kind);
          const start = previousStart;
          collected = collected.filter((item, i) => {
            if (named.length === 0) return i < start;
            if (!named.includes(item.signal.kind)) return true;
            // 寫明「境外影響減緩」時，前面各句的境外敘述也一併撤回；沒點名地區代表全部
            const sameScope = currentScope === null || item.scope === currentScope;
            return i < start && !(item.signal.kind === 'external' && sameScope);
          });
          previousStart = collected.length;
          continue;
        }
        if (LIMITED_IMPACT_RE.test(text)) {
          // Worker 子專案的型別檢查以 ES2022 為準，不能用 findLastIndex（ES2023）
          const last = collected
            .map(
              (item, i) =>
                i >= segmentStart && item.signal.kind === 'external' && item.scope === currentScope
            )
            .lastIndexOf(true);
          if (last >= 0) collected.splice(last, 1);
        }
      }

      previousStart = collected.length;
      for (const kind of kinds) {
        collected.push({
          scope,
          signal: {
            kind,
            source: 'forecast',
            hedged: HEDGE_RE.test(text),
            sourceText: raw.replace(/^(?:惟|但)\s*/, ''),
          },
        });
      }
    }
  }

  for (const { signal, scope } of collected) {
    if (!scope) {
      addSignal(national, signal);
      continue;
    }
    for (const area of MOENV_AIR_AREAS) {
      const all = MOENV_AREA_TO_COUNTIES[area];
      const counties = all.filter((c) => scope.has(c));
      if (counties.length === 0) continue;
      addSignal(
        (byArea[area] ??= []),
        counties.length === all.length ? signal : { ...signal, counties },
        area
      );
    }
  }

  return { national, byArea };
}

/** 全臺概況最多列出的訊號數，維持一行可讀 */
const MAX_NATIONAL_PHRASES = 2;
const NATIONAL_PRIORITY: readonly WeatherSignalKind[] = [
  'external',
  'accumulation',
  'surface_dust',
  'ozone',
  'fog',
  'dispersed',
];

/**
 * 將未點名地區的預報訊號寫成一句全臺概況；沒有訊號時回傳 null。
 * 保留原文的「可能」，且原文有「微量」才寫微量；原文只談迎風面或背風面時照實寫出範圍。
 */
export function summarizeNationalSignals(national: readonly WeatherSignal[]): string | null {
  const phrases = NATIONAL_PRIORITY.flatMap((kind) => {
    const signal = national.find((s) => s.kind === kind);
    if (!signal) return [];
    const maybe = signal.hedged ? '可能' : '';
    const place = /迎風/.test(signal.sourceText)
      ? '迎風面'
      : /背風|下風/.test(signal.sourceText)
        ? '背風面'
        : '';
    const text: Record<WeatherSignalKind, string> = {
      external: `${maybe}有${signal.sourceText.includes('微量') ? '微量' : ''}境外污染移入`,
      accumulation: `污染物${maybe}不容易散開`,
      surface_dust: `${maybe}有地表揚塵`,
      ozone: `臭氧${maybe}偏高`,
      fog: `${maybe}有霧或低雲`,
      dispersed: `擴散條件${maybe}不錯`,
    };
    return [place + text[kind]];
  }).slice(0, MAX_NATIONAL_PHRASES);
  return phrases.length > 0 ? `全臺概況：預報提到${phrases.join('，')}。` : null;
}

// ---------------------------------------------------------------------------
// 實測
// ---------------------------------------------------------------------------

function validMetric(
  reading: PollutantReading | null | undefined,
  key: ReadingMetricKey
): number | null {
  if (!reading || reading.missing?.includes(key)) return null;
  const value = reading[key];
  return Number.isFinite(value) ? value : null;
}

/** 平均值；只去除二進位浮點誤差（2.9、3.0、3.1 應等於 3），不做顯示用的四捨五入。 */
export function average(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  return Math.round((values.reduce((s, v) => s + v, 0) / values.length) * 1e6) / 1e6;
}

function round1(value: number): number {
  return Math.round((value + Number.EPSILON) * 10) / 10;
}

/** 背景錨點只用於全臺風型，不得以其濃度推論其他區域受境外影響 */
export const SYNOPTIC_ANCHOR_STATIONS = ['富貴角', '馬祖', '馬公', '恆春'] as const;

/** 風型角度（風的來向，含起點、不含終點；除東北風外皆為暫定，待其他季節驗證） */
function classifyWindDirection(direction: number): SynopticWindType {
  if (direction >= 340 || direction < 65) return 'northeasterly';
  if (direction < 115) return 'easterly';
  if (direction >= 180 && direction < 260) return 'southwesterly';
  return 'unclear';
}

/** 以背景錨點測站（不使用縣市平均）判定全臺綜觀風型。 */
export function summarizeSynopticWind(
  stations: Record<string, PollutantReading>
): SynopticWindSummary {
  const T = ATTRIBUTION_THRESHOLDS;
  const withSpeed = SYNOPTIC_ANCHOR_STATIONS.flatMap((name) => {
    const ws = validMetric(stations[name], 'ws');
    return ws === null ? [] : [{ name, ws, wd: validMetric(stations[name], 'wd') }];
  });
  const withDirection = withSpeed.filter(
    (s): s is typeof s & { wd: number } => s.wd !== null && s.ws >= MIN_DIRECTIONAL_WIND_SPEED
  );

  const enough = withDirection.length >= T.minAnchorStations;
  const mean = computeWindVectorMean(withDirection.map((s) => s.wd));
  const representative =
    enough && mean.direction !== null && (mean.consistency ?? 0) >= T.minAnchorConsistency
      ? mean.direction
      : null;
  const direction = representative === null ? null : Math.round(representative) % 360;
  const consistency =
    enough && mean.consistency !== null ? Math.round(mean.consistency * 100) / 100 : null;

  const isWeak =
    withSpeed.filter((s) => s.ws < T.weakWindSpeed).length >= T.minAnchorStations;
  if (isWeak) {
    return { type: 'weak', direction, consistency, anchorStations: withSpeed.map((s) => s.name) };
  }
  return {
    type: representative === null ? 'unclear' : classifyWindDirection(representative),
    direction,
    consistency,
    anchorStations: withDirection.map((s) => s.name),
  };
}

export interface LocalStationReading {
  name: string;
  /** 省略時視為非背景站 */
  type?: StationType;
  reading: PollutantReading;
}

/** 境內只設背景測站的縣市，沒有別站可用，仍採背景站風速 */
const BACKGROUND_ONLY_COUNTIES: ReadonlySet<string> = new Set(['連江縣', '金門縣']);

/**
 * 排除不能代表當地通風的測站：背景站多設在海角或高山（例：富貴角、恆春），風速常高於市區。
 * 以縣市而非當小時的資料判斷是否「只有背景站」，避免其他測站斷線時改由背景站代表全縣市。
 */
export function selectLocalWindStations<T extends LocalStationReading>(
  countyName: string,
  stations: readonly T[]
): T[] {
  if (BACKGROUND_ONLY_COUNTIES.has(countyName)) return [...stations];
  return stations.filter((s) => s.type !== 'background' && s.name !== '恆春');
}

export interface LocalWind {
  /** 平均風速（m/s，未四捨五入，供門檻比較；顯示時才取一位小數）；無法判斷時為 null */
  speed: number | null;
  /** 有效風速測站數；沒有逐站資料時為 0 */
  stationCount: number;
}

/** 縣市平均風速；沒有逐站資料時退回縣市值。 */
export function resolveLocalWind(
  countyName: string,
  reading: PollutantReading,
  stations: readonly LocalStationReading[] = []
): LocalWind {
  const speeds = selectLocalWindStations(countyName, stations)
    .map((s) => validMetric(s.reading, 'ws'))
    .filter((v): v is number => v !== null);
  const mean = average(speeds);
  if (mean !== null) return { speed: mean, stationCount: speeds.length };
  // 屏東縣的縣市值已混入恆春，沒有其他測站佐證時不採用
  if (stations.length > 0 || countyName === '屏東縣') return { speed: null, stationCount: 0 };
  return { speed: validMetric(reading, 'ws'), stationCount: 0 };
}

/** 偏北風時可對照的相鄰上風區；只列為觀測依據，不推論傳輸 */
const UPWIND_AREA_IN_NORTHEASTERLY: Partial<Record<MoenvAirAreaName, MoenvAirAreaName>> = {
  高屏: '雲嘉南',
  雲嘉南: '中部',
};

/** 綜觀風型的白話說明；風向不明時為 null */
export const SYNOPTIC_WIND_LABEL: Record<SynopticWindType, string | null> = {
  northeasterly: '背景測站大致吹東北風',
  easterly: '背景測站大致吹偏東風',
  southwesterly: '背景測站大致吹西南風',
  weak: '多數背景測站的風偏弱',
  unclear: null,
};

const KIND_LABEL: Record<WeatherSignalKind, string> = {
  external: '境外污染移入',
  accumulation: '污染物不易散開',
  dispersed: '擴散條件良好',
  surface_dust: '地表揚塵',
  ozone: '臭氧偏高',
  fog: '有霧或低雲',
};

/** 將預報與當小時實測整理成單一縣市的天氣歸因。 */
export function attributeCountyWeather(params: {
  countyName: string;
  reading: PollutantReading;
  /** 該縣市測站 */
  stations?: readonly LocalStationReading[];
  /** 觀測當日的預報敘述；沒有當日預報時傳空字串 */
  forecastText?: string;
  synopticWind?: SynopticWindSummary | null;
  /** 全臺縣市當小時讀值，供上風區對照 */
  counties?: Record<string, PollutantReading>;
  /** 查看歷史日期時為 true，依據文字改用「當時」 */
  isPast?: boolean;
}): RegionalAttribution {
  const T = ATTRIBUTION_THRESHOLDS;
  const now = params.isPast ? '當時' : '目前';
  const countyName = normalizeTaiwanCounty(params.countyName) ?? params.countyName.trim();
  const area = getMoenvAreaForCounty(countyName);
  const { national, byArea } = parseForecastSignals(params.forecastText ?? '');
  const forecastSignals = ((area && byArea[area]) || []).filter(
    (s) => !s.counties || s.counties.includes(countyName)
  );

  const aqi = validMetric(params.reading, 'aqi');
  const wind = resolveLocalWind(countyName, params.reading, params.stations);
  const isElevated = aqi !== null && aqi > T.elevatedAqi;
  const isWindy = wind.speed !== null && wind.speed >= T.dispersingWindSpeed;

  let comparable = 0;
  let hasConflict = false;
  const signals: WeatherSignal[] = [];
  const basis: string[] = [];

  for (const signal of forecastSignals) {
    let conflict = false;
    if (aqi !== null) {
      if (signal.kind === 'external') {
        comparable += 1;
        conflict = !isElevated;
      } else if (signal.kind === 'accumulation' && wind.speed !== null) {
        comparable += 1;
        conflict = !isElevated && isWindy;
      } else if (signal.kind === 'dispersed') {
        comparable += 1;
        conflict = aqi > T.unhealthyAqi;
      }
    }
    // 「可能」「稍」等保留語氣本來就容許沒發生，不算矛盾
    if (conflict && !signal.hedged) {
      hasConflict = true;
      basis.push(`官方預報提到${KIND_LABEL[signal.kind]}，但和${now}測到的不一致，先不當成原因`);
      continue;
    }
    signals.push(signal);
    basis.push(`官方預報點名這一帶：「${signal.sourceText}」`);
  }

  if (aqi === null) {
    basis.push(`${now}沒有 AQI 觀測，無法核對預報`);
  } else if (isElevated && wind.speed !== null && wind.speed < T.weakWindSpeed) {
    if (wind.stationCount >= T.minLocalWindStations) {
      signals.push({ kind: 'accumulation', source: 'observed', hedged: false, sourceText: '' });
      basis.push(
        `當地 ${wind.stationCount} 個測站平均風速只有 ${round1(wind.speed)} m/s，在地排放的污染物不容易散開`
      );
    } else {
      basis.push('有效的風速測站不足 2 站，不判斷污染物是否積在當地');
    }
  }

  const windLabel = params.synopticWind ? SYNOPTIC_WIND_LABEL[params.synopticWind.type] : null;
  if (windLabel) basis.push(windLabel);

  const upwindArea = area ? UPWIND_AREA_IN_NORTHEASTERLY[area] : undefined;
  if (upwindArea && params.synopticWind?.type === 'northeasterly') {
    const upwindPm25 = average(
      MOENV_AREA_TO_COUNTIES[upwindArea]
        .map((c) => validMetric(params.counties?.[c], 'pm25'))
        .filter((v): v is number => v !== null)
    );
    if (upwindPm25 !== null && upwindPm25 >= T.upwindElevatedPm25) {
      basis.push(`上風處的${upwindArea}${now}細懸浮微粒偏高`);
    }
  }

  return {
    area,
    signals,
    national,
    check: hasConflict ? 'conflict' : comparable > 0 ? 'match' : 'insufficient',
    basis,
  };
}
