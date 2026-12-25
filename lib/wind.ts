/**
 * 風向角度平均（零相依純函式，供排程與歸因引擎共用）。
 *
 * 風向是環狀角度，不可直接算術平均：350° 與 10° 的平均應為 0°（北風），
 * 算術平均卻會得到 180°（南風）。一律先轉為單位向量再合成。
 */

/** 風速低於此值時風向計讀值不穩定，不採用其風向（m/s，暫定） */
export const MIN_DIRECTIONAL_WIND_SPEED = 0.5;
/** 縣市各站風向一致度低於此值時，合成方向沒有代表性（暫定） */
export const MIN_COUNTY_WIND_CONSISTENCY = 0.3;

export interface WindVectorMean {
  /** 合成方向（0 至未滿 360，未取整）；沒有有效值或完全抵銷時為 null */
  direction: number | null;
  /** 一致度 R（0–1）：1 為各站同向，0 為互相抵銷；沒有有效值時為 null */
  consistency: number | null;
}

/** 等權單位向量合成，同時回傳方向與一致度 R。 */
export function computeWindVectorMean(directions: readonly number[]): WindVectorMean {
  let x = 0;
  let y = 0;
  let count = 0;
  for (const deg of directions) {
    if (!Number.isFinite(deg)) continue;
    const rad = (deg * Math.PI) / 180;
    x += Math.cos(rad);
    y += Math.sin(rad);
    count += 1;
  }
  if (count === 0) return { direction: null, consistency: null };
  const consistency = Math.min(1, Math.hypot(x, y) / count);
  if (consistency < 1e-6) return { direction: null, consistency: 0 };
  const deg = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
  // 去除浮點誤差，避免邊界角度（例：三站皆 340°）被算成 339.9999…
  return { direction: (Math.round(deg * 1e6) / 1e6) % 360, consistency };
}

export function averageWindDirection(directions: readonly number[]): number | null {
  const { direction } = computeWindVectorMean(directions);
  return direction === null ? null : Math.round(direction) % 360;
}

export interface StationWindSample {
  wd: number | null;
  ws: number | null;
}

export interface CountyWindDirection {
  /** 縣市代表風向；全縣靜風或上游缺值時為 null */
  direction: number | null;
  consistency: number | null;
  /** 上游沒有任何一站同時提供風向與風速；全縣靜風時為 false */
  missing: boolean;
}

/**
 * 由各測站風場求縣市代表風向：
 * - 只採風向、風速皆有效且風速 ≥ 0.5 m/s 的測站。
 * - 一致度過低時，合成方向可能是沒有任何測站吹過的假風向，改用風速最大測站的實測風向。
 *
 * `scripts/import-moenv-history.mjs` 有一份相同規則的純 JavaScript 版本，修改時須同步。
 */
export function resolveCountyWindDirection(
  samples: readonly StationWindSample[]
): CountyWindDirection {
  const paired = samples.filter(
    (s): s is { wd: number; ws: number } =>
      s.wd !== null && s.ws !== null && Number.isFinite(s.wd) && Number.isFinite(s.ws)
  );
  const usable = paired.filter((s) => s.ws >= MIN_DIRECTIONAL_WIND_SPEED);
  if (usable.length === 0) {
    return { direction: null, consistency: null, missing: paired.length === 0 };
  }
  const { direction, consistency } = computeWindVectorMean(usable.map((s) => s.wd));
  if (direction !== null && consistency !== null && consistency >= MIN_COUNTY_WIND_CONSISTENCY) {
    return { direction: Math.round(direction) % 360, consistency, missing: false };
  }
  const strongest = usable.reduce((best, s) => (s.ws > best.ws ? s : best));
  return { direction: Math.round(strongest.wd) % 360, consistency, missing: false };
}
