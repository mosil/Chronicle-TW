import fs from 'node:fs';
import path from 'node:path';

const factorsPath = path.resolve('public/data/factors/sources_and_plants.json');
const indexPath = path.resolve('public/data/index.json');
const dailyDir = path.resolve('public/data/daily');

const factors = JSON.parse(fs.readFileSync(factorsPath, 'utf-8'));
const indexData = JSON.parse(fs.readFileSync(indexPath, 'utf-8'));

fs.mkdirSync(dailyDir, { recursive: true });

// Deterministic pseudo-noise helper so values look realistic yet reproducible
function hashNoise(seedStr) {
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i += 1) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 1000) / 1000 - 0.5; // -0.5 to +0.5
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function round1(v) {
  return Math.round(v * 10) / 10;
}

function round2(v) {
  return Math.round(v * 100) / 100;
}

function computeAqi(pm25, pm10, o3, no2, so2) {
  const pm25Sub =
    pm25 <= 15.4
      ? (pm25 / 15.4) * 50
      : pm25 <= 35.4
        ? 51 + ((pm25 - 15.5) / 19.9) * 49
        : pm25 <= 54.4
          ? 101 + ((pm25 - 35.5) / 18.9) * 49
          : 151 + ((pm25 - 54.5) / 95.9) * 49;

  const o3Sub =
    o3 <= 54
      ? (o3 / 54) * 50
      : o3 <= 70
        ? 51 + ((o3 - 55) / 15) * 49
        : o3 <= 85
          ? 101 + ((o3 - 71) / 14) * 49
          : o3 <= 105
            ? 151 + ((o3 - 86) / 19) * 49
            : 201 + ((o3 - 106) / 94) * 99;

  const pm10Sub =
    pm10 <= 54
      ? (pm10 / 54) * 50
      : pm10 <= 125
        ? 51 + ((pm10 - 55) / 70) * 49
        : 101 + ((pm10 - 126) / 128) * 49;

  const no2Sub = (no2 / 53) * 50;
  const so2Sub = (so2 / 35) * 50;

  return Math.round(clamp(Math.max(pm25Sub, o3Sub, pm10Sub, no2Sub, so2Sub), 12, 260));
}

// Regional profiles for each of the 22 counties
const COUNTY_REGION = {
  連江縣: 'island-north',
  金門縣: 'island-west',
  澎湖縣: 'island-strait',
  基隆市: 'north',
  臺北市: 'north-urban',
  新北市: 'north-urban',
  桃園市: 'north-ind',
  新竹市: 'chumiao',
  新竹縣: 'chumiao',
  苗栗縣: 'chumiao',
  臺中市: 'central-urban',
  彰化縣: 'central',
  南投縣: 'central-inland',
  雲林縣: 'yunchianan-ind',
  嘉義市: 'yunchianan',
  嘉義縣: 'yunchianan',
  臺南市: 'yunchianan-urban',
  高雄市: 'kaoping-ind',
  屏東縣: 'kaoping-inland',
  宜蘭縣: 'east-north',
  花蓮縣: 'east',
  臺東縣: 'east',
};

const ALL_COUNTIES = Object.keys(COUNTY_REGION);

/**
 * Scenario 1: 2025-12-10 東北季風境外移入前後
 * Morning (00-06): Clean pre-front conditions.
 * 09-12: Strong NE monsoon arrives at Matsu, Fuguei Cape, Taipei, Taoyuan.
 * 15-21: Transboundary plume sweeps south + accumulates in leeward Central/South plains.
 */
function buildMonsoonCounty(county, hourNum) {
  const region = COUNTY_REGION[county];
  const n = hashNoise(`monsoon-${county}-${hourNum}`);
  // Arrival wave progression from north (hour 9) to south (hour 18)
  const wave = (centerHour, width) => Math.exp(-Math.pow((hourNum - centerHour) / width, 2));
  const ramp = (startHour, endHour) => clamp((hourNum - startHour) / (endHour - startHour), 0, 1);

  let pm25 = 14;
  let o3 = 34;
  let no2 = 12;
  let so2 = 1.8;
  let co = 0.28;
  let wd = 35;
  let ws = 2.4;

  const commute = wave(8.5, 1.8) + wave(18, 1.8);

  if (region === 'island-north') {
    pm25 = 16 + 38 * ramp(5, 13) + 6 * wave(12, 3);
    o3 = 42 + 16 * ramp(6, 15);
    no2 = 9 + 5 * ramp(6, 15);
    so2 = 2.6 + 2.2 * ramp(6, 14);
    co = 0.28 + 0.16 * ramp(6, 15);
    wd = 22 + n * 16;
    ws = 4.2 + 4.4 * ramp(5, 15);
  } else if (region === 'island-west') {
    pm25 = 20 + 42 * ramp(6, 15);
    o3 = 40 + 18 * ramp(7, 16);
    no2 = 12 + 7 * ramp(6, 15);
    so2 = 3.1 + 2.5 * ramp(6, 15);
    co = 0.34 + 0.18 * ramp(6, 16);
    wd = 28 + n * 14;
    ws = 3.8 + 3.8 * ramp(6, 15);
  } else if (region === 'island-strait') {
    pm25 = 13 + 31 * ramp(8, 17);
    o3 = 40 + 14 * ramp(8, 16);
    no2 = 7 + 4 * ramp(8, 17);
    so2 = 1.9 + 1.5 * ramp(8, 17);
    co = 0.22 + 0.12 * ramp(8, 17);
    wd = 25 + n * 14;
    ws = 5.2 + 4.0 * ramp(7, 16);
  } else if (region === 'north' || region === 'north-urban' || region === 'north-ind') {
    const urbanBoost = region === 'north-urban' ? 6 : region === 'north-ind' ? 8 : 2;
    pm25 = 11 + urbanBoost * 0.4 + 29 * ramp(6, 14) + 5 * wave(14, 3.5);
    o3 = 32 + 18 * wave(14, 4);
    no2 = 14 + urbanBoost * 0.9 + 11 * commute;
    so2 = 1.8 + (region === 'north-ind' ? 2.4 : 1.1) + 1.4 * ramp(6, 15);
    co = 0.32 + 0.26 * commute + 0.1 * ramp(6, 15);
    wd = 35 + n * 18;
    ws = 2.6 + 3.4 * ramp(6, 15);
  } else if (region === 'chumiao') {
    pm25 = 12 + 32 * ramp(7, 16);
    o3 = 35 + 16 * wave(14, 3.8);
    no2 = 12 + 7 * commute;
    so2 = 2.1 + 1.5 * ramp(7, 16);
    co = 0.28 + 0.16 * commute;
    wd = 30 + n * 16;
    ws = 3.0 + 3.2 * ramp(7, 16);
  } else if (region === 'central-urban' || region === 'central' || region === 'central-inland') {
    const leeBoost = region === 'central-inland' ? 4 : 10;
    pm25 = 15 + 37 * ramp(8, 18) + leeBoost * ramp(12, 19);
    o3 = 31 + 22 * wave(14.5, 3.5);
    no2 = 14 + (region === 'central-urban' ? 9 : 4) + 9 * commute;
    so2 = 2.4 + (region === 'central-urban' ? 2.0 : 1.3) + 1.8 * ramp(10, 18);
    co = 0.34 + 0.22 * commute + 0.12 * ramp(10, 18);
    wd = 15 + n * 24;
    ws = 2.0 + 1.8 * ramp(8, 16) - 0.8 * ramp(16, 21);
  } else if (region.startsWith('yunchianan')) {
    const indBoost = region === 'yunchianan-ind' ? 9 : region === 'yunchianan-urban' ? 5 : 2;
    pm25 = 17 + 41 * ramp(9, 19) + indBoost * ramp(12, 20);
    o3 = 33 + 23 * wave(14.5, 3.5);
    no2 = 13 + (region === 'yunchianan-urban' ? 8 : 4) + 7 * commute;
    so2 = 2.5 + (region === 'yunchianan-ind' ? 3.8 : 1.4) + 1.6 * ramp(10, 19);
    co = 0.33 + 0.18 * commute + 0.14 * ramp(11, 20);
    wd = 355 + n * 22;
    ws = 1.9 + 1.4 * ramp(9, 15) - 0.9 * ramp(16, 21);
  } else if (region.startsWith('kaoping')) {
    const indBoost = region === 'kaoping-ind' ? 11 : 6;
    pm25 = 19 + 44 * ramp(10, 20) + indBoost * ramp(13, 21);
    o3 = 34 + 26 * wave(15, 3.4);
    no2 = 16 + (region === 'kaoping-ind' ? 11 : 5) + 9 * commute;
    so2 = 3.1 + (region === 'kaoping-ind' ? 4.4 : 1.6) + 1.8 * ramp(11, 20);
    co = 0.38 + 0.24 * commute + 0.18 * ramp(12, 21);
    wd = 330 + n * 25;
    ws = 1.6 - 0.5 * ramp(14, 21); // Leeward weak wind vortex!
  } else {
    // East coast shielded by Central Mountain Range
    const northEastLeak = region === 'east-north' ? 11 : 4;
    pm25 = 8 + northEastLeak * ramp(7, 16);
    o3 = 30 + 12 * wave(14, 4);
    no2 = 7 + 4 * commute;
    so2 = 1.2 + 0.5 * ramp(8, 16);
    co = 0.21 + 0.08 * commute;
    wd = 42 + n * 18;
    ws = 2.4 + 2.2 * ramp(6, 15);
  }

  pm25 = round1(clamp(pm25 + n * 4.2, 6, 86));
  const pm10 = Math.round(clamp(pm25 * 1.85 + 12 + n * 9, 14, 158));
  o3 = Math.round(clamp(o3 + n * 5, 16, 92));
  no2 = round1(clamp(no2 + n * 2.5, 4, 48));
  so2 = round1(clamp(so2 + n * 0.6, 0.8, 14));
  co = round2(clamp(co + n * 0.05, 0.15, 1.35));
  wd = Math.round(((wd % 360) + 360) % 360);
  ws = round1(clamp(ws + n * 0.6, 0.6, 10.5));
  const aqi = computeAqi(pm25, pm10, o3, no2, so2);

  return { aqi, pm25, pm10, o3, no2, so2, co, wd, ws };
}

/**
 * Scenario 2: 2026-07-18 夏季午後光化臭氧飆升
 * Clean PM2.5 across most of island, weak SW/onshore sea breeze pushes precursors inland -> huge O3 surge 13:00-16:00.
 */
function buildSummerO3County(county, hourNum) {
  const region = COUNTY_REGION[county];
  const n = hashNoise(`summer-${county}-${hourNum}`);
  const solarCurve = Math.exp(-Math.pow((hourNum - 14.5) / 2.6, 2));
  const morningTraffic = Math.exp(-Math.pow((hourNum - 8) / 1.5, 2));
  const eveningTraffic = Math.exp(-Math.pow((hourNum - 18) / 1.5, 2));

  let pm25 = 11;
  let o3 = 24;
  let no2 = 10;
  let so2 = 1.6;
  let co = 0.25;
  let wd = 225;
  let ws = 1.9;

  if (region.startsWith('island')) {
    pm25 = 9 + 4 * solarCurve;
    o3 = 28 + 24 * solarCurve;
    no2 = 6 + 3 * morningTraffic;
    so2 = 1.4;
    co = 0.2;
    wd = 215 + n * 18;
    ws = 3.2 + 1.1 * solarCurve;
  } else if (region === 'north-urban' || region === 'north' || region === 'north-ind') {
    const basinFactor = region === 'north-urban' ? 1.15 : 0.92;
    pm25 = 12 + 8 * solarCurve;
    o3 = 22 + 76 * solarCurve * basinFactor;
    no2 = 15 + 16 * morningTraffic + 12 * eveningTraffic - 6 * solarCurve;
    so2 = 2.0 + (region === 'north-ind' ? 2.1 : 0.6);
    co = 0.31 + 0.28 * morningTraffic + 0.22 * eveningTraffic;
    wd = hourNum >= 11 && hourNum <= 17 ? 310 + n * 20 : 210 + n * 24; // Sea breeze pushes inland into Taipei Basin
    ws = 1.5 + 1.4 * solarCurve;
  } else if (region === 'chumiao') {
    pm25 = 10 + 7 * solarCurve;
    o3 = 24 + 62 * solarCurve;
    no2 = 11 + 10 * morningTraffic;
    so2 = 1.8;
    co = 0.26 + 0.16 * morningTraffic;
    wd = 285 + n * 22;
    ws = 2.0 + 1.5 * solarCurve;
  } else if (region === 'central-inland' || region === 'central-urban' || region === 'central') {
    const inlandBoost = region === 'central-inland' ? 1.25 : region === 'central-urban' ? 1.12 : 0.95;
    pm25 = 12 + 9 * solarCurve;
    o3 = 23 + 74 * solarCurve * inlandBoost;
    no2 = 13 + 12 * morningTraffic + 9 * eveningTraffic - 5 * solarCurve;
    so2 = 2.1 + (region === 'central-urban' ? 1.6 : 0.8);
    co = 0.29 + 0.21 * morningTraffic;
    wd = 280 + n * 20;
    ws = 1.4 + 1.2 * solarCurve;
  } else if (region.startsWith('yunchianan')) {
    pm25 = 13 + 9 * solarCurve;
    o3 = 25 + 68 * solarCurve;
    no2 = 12 + 9 * morningTraffic;
    so2 = 2.3 + (region === 'yunchianan-ind' ? 2.5 : 0.7);
    co = 0.28 + 0.16 * morningTraffic;
    wd = 265 + n * 22;
    ws = 1.7 + 1.4 * solarCurve;
  } else if (region.startsWith('kaoping')) {
    const inlandBoost = region === 'kaoping-inland' ? 1.26 : 1.05;
    pm25 = 13 + 10 * solarCurve;
    o3 = 24 + 73 * solarCurve * inlandBoost;
    no2 = 14 + 13 * morningTraffic + 10 * eveningTraffic - 5 * solarCurve;
    so2 = 2.6 + (region === 'kaoping-ind' ? 3.4 : 0.9);
    co = 0.32 + 0.22 * morningTraffic;
    wd = 255 + n * 20;
    ws = 1.6 + 1.3 * solarCurve;
  } else {
    pm25 = 7 + 4 * solarCurve;
    o3 = 24 + 28 * solarCurve;
    no2 = 6 + 4 * morningTraffic;
    so2 = 1.1;
    co = 0.19 + 0.07 * morningTraffic;
    wd = 155 + n * 25;
    ws = 2.2 + 1.1 * solarCurve;
  }

  pm25 = round1(clamp(pm25 + n * 3.0, 5, 36));
  const pm10 = Math.round(clamp(pm25 * 1.75 + 10 + n * 6, 12, 78));
  o3 = Math.round(clamp(o3 + n * 7, 16, 118));
  no2 = round1(clamp(no2 + n * 2.2, 4, 44));
  so2 = round1(clamp(so2 + n * 0.5, 0.8, 10));
  co = round2(clamp(co + n * 0.04, 0.14, 1.1));
  wd = Math.round(((wd % 360) + 360) % 360);
  ws = round1(clamp(ws + n * 0.5, 0.6, 6.0));
  const aqi = computeAqi(pm25, pm10, o3, no2, so2);

  return { aqi, pm25, pm10, o3, no2, so2, co, wd, ws };
}

/**
 * Scenario 3: 2026-11-30 深秋通勤尖峰與背風累積
 * Pronounced 07-09 and 17-19 NO2/CO traffic twin peaks + persistent autumn stagnation in central/southern leeward plains.
 */
function buildAutumnCommuteCounty(county, hourNum) {
  const region = COUNTY_REGION[county];
  const n = hashNoise(`autumn-${county}-${hourNum}`);
  const morningPeak = Math.exp(-Math.pow((hourNum - 8) / 1.35, 2));
  const eveningPeak = Math.exp(-Math.pow((hourNum - 18) / 1.45, 2));
  const twinPeak = morningPeak + eveningPeak * 1.1;
  const afternoonO3 = Math.exp(-Math.pow((hourNum - 14) / 2.8, 2));
  const eveningBuild = clamp((hourNum - 10) / 10, 0, 1);

  let pm25 = 16;
  let o3 = 30;
  let no2 = 14;
  let so2 = 2.0;
  let co = 0.34;
  let wd = 25;
  let ws = 2.0;

  if (region.startsWith('island')) {
    pm25 = 18 + 6 * eveningBuild;
    o3 = 38 + 12 * afternoonO3;
    no2 = 8 + 4 * twinPeak;
    so2 = 2.2;
    co = 0.25 + 0.08 * twinPeak;
    wd = 30 + n * 16;
    ws = 4.6 + n * 1.2;
  } else if (region === 'north-urban' || region === 'north' || region === 'north-ind') {
    const urban = region === 'north-urban' ? 1.25 : 0.9;
    pm25 = 13 + 7 * twinPeak + 4 * eveningBuild;
    o3 = 24 + 26 * afternoonO3 - 7 * twinPeak;
    no2 = 15 + 26 * twinPeak * urban;
    so2 = 1.9 + (region === 'north-ind' ? 2.2 : 0.7) + 0.6 * twinPeak;
    co = 0.36 + 0.52 * twinPeak * urban;
    wd = 50 + n * 20;
    ws = 2.4 + 0.8 * afternoonO3;
  } else if (region === 'chumiao') {
    pm25 = 16 + 7 * twinPeak + 5 * eveningBuild;
    o3 = 28 + 25 * afternoonO3;
    no2 = 13 + 17 * twinPeak;
    so2 = 2.2 + 0.7 * twinPeak;
    co = 0.31 + 0.34 * twinPeak;
    wd = 35 + n * 18;
    ws = 2.6;
  } else if (region.startsWith('central')) {
    const urban = region === 'central-urban' ? 1.15 : 0.85;
    pm25 = 24 + 9 * twinPeak + 12 * eveningBuild;
    o3 = 27 + 34 * afternoonO3 - 6 * twinPeak;
    no2 = 15 + 22 * twinPeak * urban;
    so2 = 2.7 + (region === 'central-urban' ? 2.1 : 1.1) + 0.8 * eveningBuild;
    co = 0.38 + 0.44 * twinPeak * urban;
    wd = 10 + n * 22;
    ws = 1.8 - 0.5 * eveningBuild;
  } else if (region.startsWith('yunchianan')) {
    pm25 = 28 + 8 * twinPeak + 14 * eveningBuild;
    o3 = 29 + 36 * afternoonO3;
    no2 = 14 + 17 * twinPeak;
    so2 = 3.0 + (region === 'yunchianan-ind' ? 3.5 : 1.1) + 0.9 * eveningBuild;
    co = 0.37 + 0.36 * twinPeak;
    wd = 350 + n * 24;
    ws = 1.6 - 0.5 * eveningBuild;
  } else if (region.startsWith('kaoping')) {
    pm25 = 31 + 10 * twinPeak + 18 * eveningBuild;
    o3 = 30 + 42 * afternoonO3 - 6 * twinPeak;
    no2 = 17 + 24 * twinPeak;
    so2 = 3.6 + (region === 'kaoping-ind' ? 4.4 : 1.4) + 1.2 * eveningBuild;
    co = 0.42 + 0.48 * twinPeak;
    wd = 325 + n * 26;
    ws = 1.4 - 0.4 * eveningBuild;
  } else {
    pm25 = 10 + 3 * twinPeak;
    o3 = 28 + 16 * afternoonO3;
    no2 = 7 + 6 * twinPeak;
    so2 = 1.2;
    co = 0.22 + 0.14 * twinPeak;
    wd = 45 + n * 18;
    ws = 2.3;
  }

  pm25 = round1(clamp(pm25 + n * 3.8, 7, 74));
  const pm10 = Math.round(clamp(pm25 * 1.8 + 14 + n * 8, 16, 140));
  o3 = Math.round(clamp(o3 + n * 5, 12, 86));
  no2 = round1(clamp(no2 + n * 2.4, 5, 62));
  so2 = round1(clamp(so2 + n * 0.6, 0.9, 13));
  co = round2(clamp(co + n * 0.05, 0.18, 1.65));
  wd = Math.round(((wd % 360) + 360) % 360);
  ws = round1(clamp(ws + n * 0.4, 0.5, 6.8));
  const aqi = computeAqi(pm25, pm10, o3, no2, so2);

  return { aqi, pm25, pm10, o3, no2, so2, co, wd, ws };
}

function buildStationReading(station, countyReading, scenarioKey, hourNum) {
  const n = hashNoise(`st-${scenarioKey}-${station.id}-${hourNum}`);
  let pm25 = countyReading.pm25;
  let o3 = countyReading.o3;
  let no2 = countyReading.no2;
  let so2 = countyReading.so2;
  let co = countyReading.co;

  const commute =
    Math.exp(-Math.pow((hourNum - 8) / 1.5, 2)) + Math.exp(-Math.pow((hourNum - 18) / 1.6, 2));

  if (station.type === 'traffic') {
    pm25 *= 1.12;
    no2 = no2 * 1.38 + 6 * commute;
    co = co * 1.42 + 0.18 * commute;
    o3 *= 0.82; // NO titration reduces O3 right next to road
  } else if (station.type === 'industrial') {
    pm25 *= 1.16;
    so2 = so2 * 1.75 + 1.8;
    no2 *= 1.12;
  } else if (station.type === 'background') {
    if (station.id === 'fugueicape' && scenarioKey === 'monsoon') {
      // Fuguei Cape is the northernmost windward sentry for NE monsoon!
      const arrive = clamp((hourNum - 5) / 8, 0, 1);
      pm25 = 11 + 36 * arrive;
      o3 = 44 + 16 * arrive;
    } else {
      pm25 *= 0.84;
      no2 *= 0.58;
      co *= 0.68;
      o3 *= 1.08;
    }
  }

  pm25 = round1(clamp(pm25 + n * 3.2, 5, 92));
  const pm10 = Math.round(clamp(pm25 * 1.82 + 10 + n * 7, 12, 165));
  o3 = Math.round(clamp(o3 + n * 5, 10, 124));
  no2 = round1(clamp(no2 + n * 2.0, 3, 72));
  so2 = round1(clamp(so2 + n * 0.6, 0.7, 18));
  co = round2(clamp(co + n * 0.05, 0.12, 1.95));
  const wd = Math.round((((countyReading.wd + n * 24) % 360) + 360) % 360);
  const ws = round1(clamp(countyReading.ws + n * 0.8, 0.4, 11.2));
  const aqi = computeAqi(pm25, pm10, o3, no2, so2);

  return { aqi, pm25, pm10, o3, no2, so2, co, wd, ws };
}

function buildPlantLoads(scenarioKey, hourNum) {
  const daytimeDemand = Math.exp(-Math.pow((hourNum - 14) / 4.8, 2));
  const eveningPeak = Math.exp(-Math.pow((hourNum - 19) / 2.2, 2));
  const loads = {};
  for (const plant of factors.powerPlants) {
    const n = hashNoise(`plant-${scenarioKey}-${plant.id}-${hourNum}`);
    let base = plant.defaultLoadPct;
    if (scenarioKey === 'summer') {
      base += 10 * daytimeDemand + 6 * eveningPeak;
    } else if (scenarioKey === 'monsoon') {
      // Taichung & Hsinta coal curtailment during severe winter air quality episodes
      if (plant.id === 'taichung' || plant.id === 'hsinta') {
        base -= 14 * clamp((hourNum - 9) / 9, 0, 1);
      } else {
        base += 5 * eveningPeak;
      }
    } else {
      base += 6 * daytimeDemand + 8 * eveningPeak;
    }
    loads[plant.id] = Math.round(clamp(base + n * 6, 38, 98));
  }
  return loads;
}

const SCENARIOS = [
  {
    date: '2025-12-10',
    key: 'monsoon',
    title: '東北季風境外移入前後',
    note: '清晨全臺空氣清新，上午強東北季風挾帶境外微粒南下，午後受中央山脈阻擋於西半部背風側持續累積，花東維持良好。',
    builder: buildMonsoonCounty,
  },
  {
    date: '2026-07-18',
    key: 'summer',
    title: '夏季午後光化臭氧飆升',
    note: '盛夏晴朗高溫、PM2.5 維持低檔，但午後海風將都會前驅物推向內陸盆地與近山區，使臺北盆地、埔里、大里與潮州臭氧顯著飆升。',
    builder: buildSummerO3County,
  },
  {
    date: '2026-11-30',
    key: 'autumn',
    title: '深秋通勤尖峰與背風累積',
    note: '早晚 07–09 時與 17–19 時呈現典型都會交通 NO2 與 CO 雙峰，傍晚中南部風速轉弱導致細懸浮微粒逐時升高。',
    builder: buildAutumnCommuteCounty,
  },
];

for (const scenario of SCENARIOS) {
  const hoursList = indexData.availableDates[scenario.date];
  const hoursObj = {};

  for (const hh of hoursList) {
    const hourNum = Number(hh);
    const counties = {};
    for (const county of ALL_COUNTIES) {
      counties[county] = scenario.builder(county, hourNum);
    }
    const stations = {};
    for (const station of factors.stations) {
      const parent = counties[station.county];
      stations[station.name] = buildStationReading(station, parent, scenario.key, hourNum);
    }
    hoursObj[hh] = {
      counties,
      stations,
      plantLoads: buildPlantLoads(scenario.key, hourNum),
    };
  }

  const output = {
    date: scenario.date,
    scenarioTitle: scenario.title,
    scenarioNote: scenario.note,
    hours: hoursObj,
  };

  fs.writeFileSync(
    path.join(dailyDir, `${scenario.date}.json`),
    JSON.stringify(output, null, 2),
    'utf-8'
  );
  console.log(`Generated ${scenario.date}.json (${hoursList.length} hours)`);
}
