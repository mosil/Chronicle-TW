/**
 * 主力火力電廠與環境部 CEMS（AQX_P_187）橋接對照表與煙囪產業分類純函式（零環境相依）
 *
 * 對齊專案既有 ID：
 * - VOL. 01《島嶼氣息》（/air）電廠 ID：taichung、hsinta、linkou、datan、tongxiao、dalin、mailiao
 * - VOL. 02《島嶼電流》（/power）設施 ID：coal-taichung、gas-hsinta、coal-linkou、gas-datan、gas-tongxiao、coal-mailiao
 * - 並完整涵蓋協和、南部、和平與主要民營燃氣電廠（長生／海湖、新桃、國光、嘉惠、森霸／豐德、星元、星能）
 */

import { normalizeTaiwanCounty, type TaiwanCountyName } from './air-area-map';

export type CemsIndustryCategory = 'power' | 'industry' | 'incinerator';

export interface PowerPlantCemsMapping {
  /** 專案統一主鍵（與 /air sources_and_plants.json 及 power_plant_history.json 一致） */
  id: string;
  /** 對應 /power live.json 設施 ID（若有） */
  powerFacilityId?: string;
  name: string;
  shortName: string;
  county: TaiwanCountyName;
  fuel: '燃煤' | '燃氣' | '燃油' | '煤氣混燒';
  /** 企業／電廠簡稱匹配關鍵詞（自動忽略台／臺差異） */
  abbrKeywords: readonly string[];
  /** 環境部固定污染源管制編號（cno）前綴白名單（可精準對應或作為輔助佐證） */
  controlNoPrefixes: readonly string[];
}

export const POWER_PLANT_CEMS_MAP: readonly PowerPlantCemsMapping[] = [
  {
    id: 'taichung',
    powerFacilityId: 'coal-taichung',
    name: '台中電廠',
    shortName: '台中',
    county: '臺中市',
    fuel: '燃煤',
    abbrKeywords: ['台中發電', '臺中發電', '台中火力', '臺中火力', '台電台中', '台電臺中', '中火'],
    controlNoPrefixes: ['L0200476', 'L02A', 'B0200476'],
  },
  {
    id: 'hsinta',
    powerFacilityId: 'gas-hsinta',
    name: '興達電廠',
    shortName: '興達',
    county: '高雄市',
    fuel: '煤氣混燒',
    abbrKeywords: ['興達發電', '興達電廠', '興達火力', '台電興達'],
    controlNoPrefixes: ['S2700229', 'S27A', 'E2700229'],
  },
  {
    id: 'linkou',
    powerFacilityId: 'coal-linkou',
    name: '林口電廠',
    shortName: '林口',
    county: '新北市',
    fuel: '燃煤',
    abbrKeywords: ['林口發電', '林口電廠', '林口火力', '台電林口'],
    controlNoPrefixes: ['F1700825', 'F17A'],
  },
  {
    id: 'datan',
    powerFacilityId: 'gas-datan',
    name: '大潭電廠',
    shortName: '大潭',
    county: '桃園市',
    fuel: '燃氣',
    abbrKeywords: ['大潭發電', '大潭電廠', '台電大潭'],
    controlNoPrefixes: ['H5304829', 'H53A'],
  },
  {
    id: 'tongxiao',
    powerFacilityId: 'gas-tongxiao',
    name: '通霄電廠',
    shortName: '通霄',
    county: '苗栗縣',
    fuel: '燃氣',
    abbrKeywords: ['通霄發電', '通霄電廠', '台電通霄'],
    controlNoPrefixes: ['K7000181', 'K70A'],
  },
  {
    id: 'dalin',
    name: '大林電廠',
    shortName: '大林',
    county: '高雄市',
    fuel: '煤氣混燒',
    abbrKeywords: ['大林發電', '大林電廠', '大林火力', '台電大林'],
    controlNoPrefixes: ['E5600898', 'E56A'],
  },
  {
    id: 'mailiao',
    powerFacilityId: 'coal-mailiao',
    name: '麥寮電廠',
    shortName: '麥寮',
    county: '雲林縣',
    fuel: '燃煤',
    abbrKeywords: ['麥寮汽電', '麥寮發電', '麥寮電廠'],
    controlNoPrefixes: ['P5801727', 'P58A'],
  },
  {
    id: 'hsiehho',
    name: '協和電廠',
    shortName: '協和',
    county: '基隆市',
    fuel: '燃油',
    abbrKeywords: ['協和發電', '協和電廠', '台電協和'],
    controlNoPrefixes: ['C1400328', 'C14A'],
  },
  {
    id: 'nanpu',
    name: '南部電廠',
    shortName: '南部',
    county: '高雄市',
    fuel: '燃氣',
    abbrKeywords: ['南部發電', '南部電廠', '台電南部'],
    controlNoPrefixes: ['E5400718', 'E54A'],
  },
  {
    id: 'hoping',
    name: '和平電廠',
    shortName: '和平',
    county: '花蓮縣',
    fuel: '燃煤',
    abbrKeywords: ['和平電力', '和平電廠', '和平發電'],
    controlNoPrefixes: ['U9700161', 'U97A'],
  },
  // 主要民營燃氣電廠（IPP）
  {
    id: 'everpower',
    name: '長生電廠（海湖）',
    shortName: '長生',
    county: '桃園市',
    fuel: '燃氣',
    abbrKeywords: ['長生電力', '長生電廠', '海湖電廠', '海湖發電'],
    controlNoPrefixes: ['H4606964'],
  },
  {
    id: 'hsintao',
    name: '新桃電廠',
    shortName: '新桃',
    county: '新竹縣',
    fuel: '燃氣',
    abbrKeywords: ['新桃電力', '新桃電廠', '新桃發電'],
    controlNoPrefixes: ['J5601356'],
  },
  {
    id: 'kuokuang',
    name: '國光電廠',
    shortName: '國光',
    county: '桃園市',
    fuel: '燃氣',
    abbrKeywords: ['國光電力', '國光電廠', '國光發電'],
    controlNoPrefixes: ['H4808568'],
  },
  {
    id: 'chiahui',
    name: '嘉惠電廠',
    shortName: '嘉惠',
    county: '嘉義縣',
    fuel: '燃氣',
    abbrKeywords: ['嘉惠電力', '嘉惠電廠', '嘉惠發電'],
    controlNoPrefixes: ['Q6902579'],
  },
  {
    id: 'sunba',
    name: '森霸電廠（豐德）',
    shortName: '森霸',
    county: '臺南市',
    fuel: '燃氣',
    abbrKeywords: ['森霸電力', '森霸電廠', '豐德電廠', '豐德發電'],
    controlNoPrefixes: ['R9300592'],
  },
  {
    id: 'starbuck',
    name: '星元電廠',
    shortName: '星元',
    county: '彰化縣',
    fuel: '燃氣',
    abbrKeywords: ['星元電力', '星元電廠', '星元發電'],
    controlNoPrefixes: ['N1506253'],
  },
  {
    id: 'hsingneng',
    name: '星能電廠',
    shortName: '星能',
    county: '彰化縣',
    fuel: '燃氣',
    abbrKeywords: ['星能電力', '星能電廠', '星能發電'],
    controlNoPrefixes: ['N1505836'],
  },
];

const PLANT_BY_ID = new Map<string, PowerPlantCemsMapping>();
const POWER_FACILITY_ALIAS_TO_ID = new Map<string, string>();

for (const plant of POWER_PLANT_CEMS_MAP) {
  PLANT_BY_ID.set(plant.id, plant);
  if (plant.powerFacilityId) {
    POWER_FACILITY_ALIAS_TO_ID.set(plant.powerFacilityId, plant.id);
  }
}

function normalizeMatchText(raw: string): string {
  return raw.trim().replace(/\s+/g, '').replace(/台/g, '臺').toUpperCase();
}

/**
 * 將 /air 電廠 ID（如 taichung）或 /power 設施 ID（如 coal-taichung）統一轉換為標準電廠主鍵。
 */
export function resolvePlantIdAlias(id: string): string | null {
  const cleaned = id.trim().toLowerCase();
  if (!cleaned) return null;
  if (PLANT_BY_ID.has(cleaned)) return cleaned;
  return POWER_FACILITY_ALIAS_TO_ID.get(cleaned) ?? null;
}

export function getPowerPlantCemsMapping(id: string): PowerPlantCemsMapping | null {
  const resolved = resolvePlantIdAlias(id);
  return resolved ? (PLANT_BY_ID.get(resolved) ?? null) : null;
}

/**
 * 以「縣市＋管制編號前綴／公司簡稱關鍵詞」將 CEMS 紀錄精準對應至主力火力電廠。
 * 採雙重保護：若提供縣市且與電廠所在地不符，拒絕僅靠簡稱跨縣市誤配。
 */
export function matchCemsRecordToPlant(input: {
  county?: string | null;
  abbr?: string | null;
  cno?: string | null;
}): PowerPlantCemsMapping | null {
  const normalizedCounty = normalizeTaiwanCounty(input.county ?? '');
  const normalizedCno = normalizeMatchText(input.cno ?? '');
  const normalizedAbbr = normalizeMatchText(input.abbr ?? '');

  // 1. 管制編號前綴優先精準匹配（管制編號首碼即隱含縣市別）
  if (normalizedCno.length >= 4) {
    for (const plant of POWER_PLANT_CEMS_MAP) {
      if (normalizedCounty && plant.county !== normalizedCounty) continue;
      if (plant.controlNoPrefixes.some((prefix) => normalizedCno.startsWith(prefix.toUpperCase()))) {
        return plant;
      }
    }
  }

  // 2. 縣市＋公司／電廠簡稱關鍵詞匹配
  if (normalizedAbbr) {
    for (const plant of POWER_PLANT_CEMS_MAP) {
      if (normalizedCounty && plant.county !== normalizedCounty) continue;
      const matched = plant.abbrKeywords.some((kw) =>
        normalizedAbbr.includes(normalizeMatchText(kw))
      );
      if (matched) return plant;
    }
  }

  return null;
}

const INCINERATOR_RE =
  /焚化廠|焚化爐|垃圾資源回收|資源回收廠|廢棄物焚化|垃圾焚化|生質能中心|榮民環境|焚化/;

const POWER_INDUSTRY_RE =
  /發電廠|火力發電|電廠|電力股份|電力公司|汽電廠|麥寮汽電|和平電力|長生電力|新桃電力|國光電力|嘉惠電力|森霸電力|星元電力|星能電力|複循環|台電.*發電|臺電.*發電/;

/**
 * 煙囪產業分類純函式：
 * - `power`：發電業（台電與民營火力電廠）
 * - `incinerator`：垃圾／事業廢棄物焚化爐
 * - `industry`：鋼鐵、石化、水泥、造紙與一般製造業固定污染源
 */
export function classifyCemsIndustry(
  abbr: string,
  cno?: string | null,
  matchedPlantId?: string | null
): CemsIndustryCategory {
  if (matchedPlantId) return 'power';

  const normalizedAbbr = (abbr || '').trim().replace(/台/g, '臺');
  if (INCINERATOR_RE.test(normalizedAbbr)) {
    return 'incinerator';
  }
  if (POWER_INDUSTRY_RE.test(normalizedAbbr)) {
    return 'power';
  }

  // 最後輔助檢查：若無明確 matchedPlantId 但 cno 符合已知電廠前綴，歸類為 power
  if (cno) {
    const plant = matchCemsRecordToPlant({ abbr: normalizedAbbr, cno });
    if (plant) return 'power';
  }

  return 'industry';
}
