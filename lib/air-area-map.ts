/**
 * 臺灣 22 縣市與環境部 10 大空品區標準對照表（零環境相依、純函式）
 * 支援「臺／台」字體容錯、縣市簡稱與環保局尾綴清洗（如「台中市環保局」→「臺中市」）。
 */

export const MOENV_AIR_AREAS = [
  '北部',
  '竹苗',
  '中部',
  '雲嘉南',
  '高屏',
  '宜蘭',
  '花東',
  '馬祖',
  '金門',
  '澎湖',
] as const;

export type MoenvAirAreaName = (typeof MOENV_AIR_AREAS)[number];

export const ALL_TAIWAN_COUNTIES = [
  '基隆市',
  '臺北市',
  '新北市',
  '桃園市',
  '新竹市',
  '新竹縣',
  '苗栗縣',
  '臺中市',
  '彰化縣',
  '南投縣',
  '雲林縣',
  '嘉義市',
  '嘉義縣',
  '臺南市',
  '高雄市',
  '屏東縣',
  '宜蘭縣',
  '花蓮縣',
  '臺東縣',
  '澎湖縣',
  '金門縣',
  '連江縣',
] as const;

export type TaiwanCountyName = (typeof ALL_TAIWAN_COUNTIES)[number];

export const COUNTY_TO_MOENV_AREA: Record<TaiwanCountyName, MoenvAirAreaName> = {
  基隆市: '北部',
  臺北市: '北部',
  新北市: '北部',
  桃園市: '北部',
  新竹市: '竹苗',
  新竹縣: '竹苗',
  苗栗縣: '竹苗',
  臺中市: '中部',
  彰化縣: '中部',
  南投縣: '中部',
  雲林縣: '雲嘉南',
  嘉義市: '雲嘉南',
  嘉義縣: '雲嘉南',
  臺南市: '雲嘉南',
  高雄市: '高屏',
  屏東縣: '高屏',
  宜蘭縣: '宜蘭',
  花蓮縣: '花東',
  臺東縣: '花東',
  澎湖縣: '澎湖',
  金門縣: '金門',
  連江縣: '馬祖',
};

export const MOENV_AREA_TO_COUNTIES: Record<MoenvAirAreaName, readonly TaiwanCountyName[]> = {
  北部: ['基隆市', '臺北市', '新北市', '桃園市'],
  竹苗: ['新竹市', '新竹縣', '苗栗縣'],
  中部: ['臺中市', '彰化縣', '南投縣'],
  雲嘉南: ['雲林縣', '嘉義市', '嘉義縣', '臺南市'],
  高屏: ['高雄市', '屏東縣'],
  宜蘭: ['宜蘭縣'],
  花東: ['花蓮縣', '臺東縣'],
  馬祖: ['連江縣'],
  金門: ['金門縣'],
  澎湖: ['澎湖縣'],
};

const COUNTY_SET = new Set<string>(ALL_TAIWAN_COUNTIES);

const COUNTY_SHORT_ALIASES: Record<string, TaiwanCountyName> = {
  基隆: '基隆市',
  臺北: '臺北市',
  新北: '新北市',
  桃園: '桃園市',
  苗栗: '苗栗縣',
  臺中: '臺中市',
  彰化: '彰化縣',
  南投: '南投縣',
  雲林: '雲林縣',
  臺南: '臺南市',
  高雄: '高雄市',
  屏東: '屏東縣',
  宜蘭: '宜蘭縣',
  花蓮: '花蓮縣',
  臺東: '臺東縣',
  澎湖: '澎湖縣',
  金門: '金門縣',
  連江: '連江縣',
  馬祖: '連江縣',
};

const MOENV_AREA_ALIASES: Record<string, MoenvAirAreaName> = {
  北部: '北部',
  北部空品區: '北部',
  竹苗: '竹苗',
  竹苗空品區: '竹苗',
  中部: '中部',
  中部空品區: '中部',
  雲嘉南: '雲嘉南',
  雲嘉南空品區: '雲嘉南',
  高屏: '高屏',
  高屏空品區: '高屏',
  宜蘭: '宜蘭',
  宜蘭空品區: '宜蘭',
  花東: '花東',
  花東空品區: '花東',
  馬祖: '馬祖',
  馬祖空品區: '馬祖',
  連江: '馬祖',
  連江縣: '馬祖',
  金門: '金門',
  金門空品區: '金門',
  金門縣: '金門',
  澎湖: '澎湖',
  澎湖空品區: '澎湖',
  澎湖縣: '澎湖',
};

/**
 * 將環境部／環保局／各種「台」字寫法正規化為標準臺灣 22 縣市全稱（統一以「臺」字表示）。
 * 無法辨識時回傳 null。
 */
export function normalizeTaiwanCounty(raw: unknown): TaiwanCountyName | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw
    .trim()
    .replace(/\s+/g, '')
    .replace(/政府|環境保護局|環保局/g, '')
    .replace(/台/g, '臺');

  if (!cleaned) return null;
  if (COUNTY_SET.has(cleaned)) {
    return cleaned as TaiwanCountyName;
  }
  if (cleaned in COUNTY_SHORT_ALIASES) {
    return COUNTY_SHORT_ALIASES[cleaned];
  }
  for (const county of ALL_TAIWAN_COUNTIES) {
    if (cleaned.startsWith(county)) {
      return county;
    }
  }
  return null;
}

/**
 * 將環境部空品預報的 Area 名稱正規化為標準 10 大空品區之一。
 */
export function normalizeMoenvAreaName(raw: unknown): MoenvAirAreaName | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/\s+/g, '').replace(/台/g, '臺');
  if (!cleaned) return null;
  if (cleaned in MOENV_AREA_ALIASES) {
    return MOENV_AREA_ALIASES[cleaned];
  }
  const withoutSuffix = cleaned.replace(/空品區$|地區$|區$/g, '');
  if (withoutSuffix in MOENV_AREA_ALIASES) {
    return MOENV_AREA_ALIASES[withoutSuffix];
  }
  const county = normalizeTaiwanCounty(cleaned);
  if (county) {
    return COUNTY_TO_MOENV_AREA[county];
  }
  return null;
}

/**
 * 查詢任一縣市所屬之環境部 10 大空品區（支援「台／臺」容錯）。
 */
export function getMoenvAreaForCounty(countyRaw: string): MoenvAirAreaName | null {
  const county = normalizeTaiwanCounty(countyRaw);
  if (!county) return null;
  return COUNTY_TO_MOENV_AREA[county];
}

/**
 * 查詢環境部空品區涵蓋之所有標準縣市清單。
 */
export function getCountiesInMoenvArea(areaRaw: string): readonly TaiwanCountyName[] {
  const area = normalizeMoenvAreaName(areaRaw);
  if (!area) return [];
  return MOENV_AREA_TO_COUNTIES[area];
}
