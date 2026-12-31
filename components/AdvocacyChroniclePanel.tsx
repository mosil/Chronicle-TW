'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Building2,
  CalendarClock,
  Database,
  ExternalLink,
  FilePenLine,
  Filter,
  Landmark,
  Megaphone,
  Newspaper,
  RotateCcw,
  Scale,
  Search,
  ShieldAlert,
  ShieldCheck,
  Users,
} from 'lucide-react';
import {
  ADVOCACY_EVENT_TYPE_META,
  ADVOCACY_TARGET_META,
  GOVERNING_PARTY_META,
  TERM_BANDS_META,
  buildCountyChronicleSeries,
  buildGitHubIssueSubmissionUrl,
  resolveEventSource,
  collectAdvocacyGroupCounts,
  computeAdvocacyCoverageStats,
  computeEventAirQualityCrossRef,
  computeTermAdvocacyDensity,
  dateToTimelineFraction,
  filterAdvocacyEvents,
  getCountyPartySegments,
  getTermIdForDate,
  validateAdvocacyEvent,
} from '@/lib/advocacy';
import { ACCUMULATING_TERM, getTimelineEndIso, isSeedAggregate } from '@/lib/currentTerm';
import { ADVOCACY_EVENTS_DATA, TERMS_AGGREGATE } from '@/lib/dataset';
import type {
  AdvocacyEventRecord,
  AdvocacyEventType,
  AdvocacyTarget,
  ChronicleMetricMode,
  DataIndexFile,
  PreElectionFilterMode,
  WorldThemeId,
} from '@/lib/types';
import { useCurrentTermProgress } from '@/hooks/useCurrentTermProgress';
import ExpandableNote from './ExpandableNote';
import SeedDataBadge from './SeedDataBadge';

const IS_HISTORY_SEED = isSeedAggregate(TERMS_AGGREGATE);

interface AdvocacyChroniclePanelProps {
  dataIndex: DataIndexFile;
  selectedCounty: string;
  worldTheme?: WorldThemeId;
  onSelectCounty: (county: string) => void;
}

const TARGET_OPTIONS: { id: AdvocacyTarget | 'all'; label: string }[] = [
  { id: 'all', label: '全部訴求對象' },
  { id: 'local_gov', label: '地方縣市政府' },
  { id: 'central_gov', label: '中央部會' },
  { id: 'facility', label: '國營或大型設施' },
  { id: 'candidates', label: '全體選舉候選人' },
];

const EVENT_TYPE_OPTIONS: { id: AdvocacyEventType | 'all'; label: string }[] = [
  { id: 'all', label: '全部類型' },
  { id: 'protest', label: '街頭遊行抗議' },
  { id: 'press', label: '記者會聲明' },
  { id: 'hearing', label: '環評公聽會' },
];

const PRE_ELECTION_OPTIONS: { id: PreElectionFilterMode; label: string }[] = [
  { id: 'all', label: '全部時段' },
  { id: 'exclude', label: '排除選前 90 天' },
  { id: 'only', label: '僅看選前 90 天' },
];

const REPRESENTATIVE_COUNTIES = [
  '臺中市',
  '高雄市',
  '臺北市',
  '新北市',
  '基隆市',
  '桃園市',
  '彰化縣',
  '南投縣',
  '雲林縣',
  '嘉義市',
  '臺南市',
  '屏東縣',
  '花蓮縣',
  '臺東縣',
];

function EventTypeIcon({
  type,
  className = 'h-3.5 w-3.5',
}: {
  type: AdvocacyEventType;
  className?: string;
}) {
  if (type === 'protest') return <Megaphone className={className} aria-hidden="true" />;
  if (type === 'press') return <Newspaper className={className} aria-hidden="true" />;
  return <Landmark className={className} aria-hidden="true" />;
}

export default function AdvocacyChroniclePanel({
  dataIndex,
  selectedCounty,
  worldTheme = 'papercraft',
  onSelectCounty,
}: AdvocacyChroniclePanelProps) {
  const isCastle = worldTheme === 'castlevania';
  const isStorybook = worldTheme === 'storybook';
  const isWuxia = worldTheme === 'wuxia';
  const isXianxia = worldTheme === 'xianxia';

  // Strictly default OFF per neutrality spec (user must manually enable party bands)
  const [showPartyBands, setShowPartyBands] = useState<boolean>(false);
  const [metricMode, setMetricMode] = useState<ChronicleMetricMode>('pm25');
  const [selectedGroup, setSelectedGroup] = useState<string>('all');
  const [selectedTarget, setSelectedTarget] = useState<AdvocacyTarget | 'all'>('all');
  const [selectedEventType, setSelectedEventType] = useState<AdvocacyEventType | 'all'>('all');
  const [preElectionMode, setPreElectionMode] = useState<PreElectionFilterMode>('all');
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [hoveredEventId, setHoveredEventId] = useState<string | null>(null);

  // Guardrail: only render events that pass strict fact-checking & https URL validation
  const verifiedEvents = useMemo(
    () => ADVOCACY_EVENTS_DATA.events.filter(
        // 原文失效又沒有備份的事件不顯示
        (ev) => validateAdvocacyEvent(ev).valid && resolveEventSource(ev) !== null
      ),
    []
  );

  // Transparent coverage stats across the full public chronicle database
  const coverageStats = useMemo(
    () => computeAdvocacyCoverageStats(verifiedEvents),
    [verifiedEvents]
  );

  // Event counts per county for clear county selector labeling
  const eventCountByCounty = useMemo(() => {
    const map: Record<string, number> = {};
    for (const ev of verifiedEvents) {
      map[ev.county] = (map[ev.county] ?? 0) + 1;
    }
    return map;
  }, [verifiedEvents]);

  // All NGO groups active in current county with counts (or nationwide fallback)
  const countyGroupCounts = useMemo(() => {
    const local = collectAdvocacyGroupCounts(verifiedEvents, selectedCounty);
    return local.length > 0 ? local : collectAdvocacyGroupCounts(verifiedEvents, 'all');
  }, [verifiedEvents, selectedCounty]);

  // Ensure selectedGroup resets gracefully if county switches to one without that group
  const effectiveGroup =
    selectedGroup === 'all' || countyGroupCounts.some((g) => g.name === selectedGroup)
      ? selectedGroup
      : 'all';

  const filteredEvents = useMemo(
    () =>
      filterAdvocacyEvents(verifiedEvents, {
        county: selectedCounty,
        group: effectiveGroup,
        target: selectedTarget,
        eventType: selectedEventType,
        preElectionMode,
      }),
    [verifiedEvents, selectedCounty, effectiveGroup, selectedTarget, selectedEventType, preElectionMode]
  );

  const hasActiveFilter =
    effectiveGroup !== 'all' ||
    selectedTarget !== 'all' ||
    selectedEventType !== 'all' ||
    preElectionMode !== 'all';

  const resetFilters = () => {
    setSelectedGroup('all');
    setSelectedTarget('all');
    setSelectedEventType('all');
    setPreElectionMode('all');
  };

  // 2014/12 起的逐月實測序列
  const series = useMemo(
    () => buildCountyChronicleSeries(selectedCounty, TERMS_AGGREGATE),
    [selectedCounty]
  );

  // 新任期只延長時間軸與標示最新觀測位置，不畫曲線，避免接在示範資料後面被誤讀
  const { latestDate: latestObservedDate } = useCurrentTermProgress(dataIndex);
  const timelineEndIso = getTimelineEndIso(latestObservedDate);
  const accumulatingEventCount = useMemo(
    () =>
      filteredEvents.filter((ev) => getTermIdForDate(ev.date) === ACCUMULATING_TERM.termId).length,
    [filteredEvents]
  );

  const partySegments = useMemo(
    () => getCountyPartySegments(selectedCounty),
    [selectedCounty]
  );

  // Active selected event defaults to the most recent filtered event for seamless discovery
  const activeEvent: AdvocacyEventRecord | null = useMemo(() => {
    if (filteredEvents.length === 0) return null;
    if (selectedEventId) {
      const found = filteredEvents.find((ev) => ev.id === selectedEventId);
      if (found) return found;
    }
    return filteredEvents[filteredEvents.length - 1];
  }, [filteredEvents, selectedEventId]);

  const hoveredEvent = useMemo(
    () => (hoveredEventId ? filteredEvents.find((e) => e.id === hoveredEventId) ?? null : null),
    [filteredEvents, hoveredEventId]
  );

  const activeCrossRef = useMemo(
    () => (activeEvent ? computeEventAirQualityCrossRef(activeEvent, TERMS_AGGREGATE) : null),
    [activeEvent]
  );
  const activeSource = activeEvent ? resolveEventSource(activeEvent) : null;

  const densityRows = useMemo(
    () => computeTermAdvocacyDensity(selectedCounty, filteredEvents, TERMS_AGGREGATE),
    [selectedCounty, filteredEvents]
  );

  const maxDensity = useMemo(
    () =>
      Math.max(
        1,
        ...densityRows.map((r) => (r.densityPer100BadDays !== null ? r.densityPer100BadDays : 0))
      ),
    [densityRows]
  );

  const githubIssueUrl = useMemo(
    () => buildGitHubIssueSubmissionUrl(selectedCounty),
    [selectedCounty]
  );

  // SVG Timeline geometry (920 x 312 crisp responsive viewBox)
  const svgW = 920;
  const svgH = 312;
  const padL = 48;
  const padR = 20;
  const padT = 32;
  const padB = 34;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const lastSeriesMonth = series[series.length - 1]?.key ?? '';

  const seriesLookup = useMemo(() => {
    const map = new Map<string, { pm25: number; over100Days: number; nationalPm25: number }>();
    for (const pt of series) {
      map.set(pt.key, {
        pm25: pt.pm25,
        over100Days: pt.over100Days,
        nationalPm25: pt.nationalPm25,
      });
    }
    return map;
  }, [series]);

  const { maxVal, countyPath, areaPath, nationalPath, yTicks } = useMemo(() => {
    if (series.length === 0) {
      return { maxVal: 40, countyPath: '', areaPath: '', nationalPath: '', yTicks: [0, 20, 40] };
    }
    const countyVals = series.map((p) => (metricMode === 'pm25' ? p.pm25 : p.over100Days));
    const natVals = series.map((p) =>
      metricMode === 'pm25' ? p.nationalPm25 : p.nationalOver100Days
    );
    const rawMax = Math.max(...countyVals, ...natVals, metricMode === 'pm25' ? 24 : 8);
    const niceMax =
      metricMode === 'pm25' ? Math.ceil((rawMax * 1.18) / 5) * 5 : Math.ceil((rawMax * 1.2) / 2) * 2;

    const xAt = (dateIso: string) => padL + dateToTimelineFraction(dateIso, timelineEndIso) * plotW;
    const yAt = (v: number) => padT + plotH - (v / niceMax) * plotH;

    const cPath = series
      .map(
        (p, idx) =>
          `${idx === 0 ? 'M' : 'L'}${xAt(p.dateIso).toFixed(1)},${yAt(
            metricMode === 'pm25' ? p.pm25 : p.over100Days
          ).toFixed(1)}`
      )
      .join(' ');

    const nPath = series
      .map(
        (p, idx) =>
          `${idx === 0 ? 'M' : 'L'}${xAt(p.dateIso).toFixed(1)},${yAt(
            metricMode === 'pm25' ? p.nationalPm25 : p.nationalOver100Days
          ).toFixed(1)}`
      )
      .join(' ');

    const firstX = xAt(series[0].dateIso).toFixed(1);
    const lastX = xAt(series[series.length - 1].dateIso).toFixed(1);
    const baseY = (padT + plotH).toFixed(1);
    const aPath = `${cPath} L${lastX},${baseY} L${firstX},${baseY} Z`;

    const ticks = [0, niceMax * 0.25, niceMax * 0.5, niceMax * 0.75, niceMax].map((v) =>
      Math.round(v * 10) / 10
    );

    return { maxVal: niceMax, countyPath: cPath, areaPath: aPath, nationalPath: nPath, yTicks: ticks };
  }, [series, metricMode, padL, padT, plotW, plotH, timelineEndIso]);

  // Compute non-overlapping pin positions anchored directly on the air-quality curve
  const positionedMarkers = useMemo(() => {
    const placed: {
      event: AdvocacyEventRecord;
      x: number;
      curveY: number;
      pinY: number;
      metricVal: number | null;
    }[] = [];

    for (const ev of filteredEvents) {
      const frac = dateToTimelineFraction(ev.date, timelineEndIso);
      const x = padL + frac * plotW;
      const monthKey = ev.date.slice(0, 7);
      const matched = seriesLookup.get(monthKey);
      const metricVal = matched
        ? metricMode === 'pm25'
          ? matched.pm25
          : matched.over100Days
        : null;
      const curveY = padT + plotH - ((metricVal ?? 0) / maxVal) * plotH;

      // 圖釘優先放在曲線上方；被鄰近圖釘占住時先往上找空位，頂到上緣再往下找，避免互相蓋住點不到
      const minPinY = padT + 18;
      const maxPinY = padT + plotH - 12;
      const basePinY = Math.max(padT + 22, curveY - 24);
      const isFree = (y: number) =>
        placed.every((prev) => Math.abs(prev.x - x) >= 26 || Math.abs(prev.pinY - y) >= 24);
      const slots = [basePinY];
      for (let y = basePinY - 25; y >= minPinY; y -= 25) slots.push(y);
      for (let y = basePinY + 25; y <= maxPinY; y += 25) slots.push(y);
      const pinY = slots.find(isFree) ?? basePinY;

      placed.push({ event: ev, x, curveY, pinY, metricVal });
    }
    return placed;
  }, [filteredEvents, seriesLookup, metricMode, maxVal, padL, padT, plotW, plotH, timelineEndIso]);

  const previewMarker = useMemo(() => {
    const targetId = hoveredEvent?.id ?? activeEvent?.id ?? null;
    if (!targetId) return null;
    return positionedMarkers.find((m) => m.event.id === targetId) ?? null;
  }, [positionedMarkers, hoveredEvent, activeEvent]);

  const yearsTicks = Array.from(
    { length: Number(timelineEndIso.slice(0, 4)) - 2014 },
    (_, i) => 2015 + i
  );

  const accumulatingX =
    padL + dateToTimelineFraction(ACCUMULATING_TERM.start, timelineEndIso) * plotW;
  const latestX = latestObservedDate
    ? padL + dateToTimelineFraction(latestObservedDate, timelineEndIso) * plotW
    : 0;

  const distinctPartiesInCounty = useMemo(() => {
    const seen = new Set<string>();
    const list: (typeof partySegments)[number]['party'][] = [];
    for (const seg of partySegments) {
      if (!seen.has(seg.party)) {
        seen.add(seg.party);
        list.push(seg.party);
      }
    }
    return list;
  }, [partySegments]);

  const countyLineColor = isCastle
    ? '#F0B65B'
    : isStorybook
      ? '#C8533C'
      : isWuxia
        ? '#B83B2E'
        : isXianxia
          ? '#F2C96B'
          : '#9A3412';
  const countyAreaColor = isCastle
    ? 'rgba(240, 182, 91, 0.12)'
    : isStorybook
      ? 'rgba(224, 107, 83, 0.12)'
      : isWuxia
        ? 'rgba(184, 59, 46, 0.09)'
        : isXianxia
          ? 'rgba(242, 201, 107, 0.12)'
          : 'rgba(154, 52, 18, 0.11)';
  const nationalLineColor = isCastle
    ? '#8F82AC'
    : isStorybook
      ? '#5A869E'
      : isWuxia
        ? '#5B7B8C'
        : isXianxia
          ? '#8BD3E6'
          : '#6F6355';

  return (
    <div className="min-w-0 max-w-full space-y-4" data-testid="advocacy-chronicle-panel">
      {/* =====================================================================
          TRANSPARENT DATABASE COVERAGE BAR (5-Theme)
      ===================================================================== */}
      <div
        data-testid="advocacy-coverage-bar"
        className="flex flex-col gap-2.5 rounded-xl border border-[#D4C3A3] bg-gradient-to-r from-[#F9F2E3] via-[#FDF8EC] to-[#F6ECDA] px-4 py-3 shadow-2xs sm:flex-row sm:items-center sm:justify-between castle:border-[#4D3D6A] castle:from-[#1B142C] castle:via-[#221936] castle:to-[#1A1329] storybook:border-[#C9B9A6] storybook:from-[#FAF5EB] storybook:via-[#FDF9F0] storybook:to-[#F2E9D8] wuxia:border-[#C5BBA8] wuxia:from-[#F7F3EA] wuxia:via-[#FAF6EE] wuxia:to-[#EFE8D9] xianxia:border-[#2E5466] xianxia:from-[#122634] xianxia:via-[#152936] xianxia:to-[#10222E]"
      >
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[0.8125rem] text-[#4A3B2D] castle:text-[#DCD1EA] xianxia:text-[#CBE0E3]">
          <span className="inline-flex items-center gap-1.5 font-serif font-bold text-[#332419] castle:text-[#F2D591] xianxia:text-[#F2C96B]">
            <Database
              className="h-3.5 w-3.5 shrink-0 text-[#9A3412] castle:text-[#E5C17A] xianxia:text-[#F2C96B]"
              aria-hidden="true"
            />
            <span>公開編年史覆蓋統計</span>
          </span>
          <span className="hidden text-[#C5B293] sm:inline castle:text-[#584875] xianxia:text-[#3E6A7D]" aria-hidden="true">
            •
          </span>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>
              目前共收錄{' '}
              <strong
                data-testid="coverage-total-count"
                className="font-mono font-bold text-[#332419] tabular-nums castle:text-[#FFF3D1] xianxia:text-[#EFF6F6]"
              >
                {coverageStats.totalEvents}
              </strong>{' '}
              筆公開紀錄
            </span>
            <span className="text-[#C5B293] castle:text-[#584875] xianxia:text-[#3E6A7D]" aria-hidden="true">
              ｜
            </span>
            <span className="inline-flex items-center gap-1">
              <ShieldCheck
                className="h-3.5 w-3.5 shrink-0 text-[#2E6B52] castle:text-[#6EE7B7] xianxia:text-[#7CE0C3]"
                aria-hidden="true"
              />
              <span>
                已直連查證{' '}
                <strong
                  data-testid="coverage-verified-count"
                  className="font-mono font-bold text-[#1E5641] tabular-nums castle:text-[#7EF0C0] xianxia:text-[#7CE0C3]"
                >
                  {coverageStats.directVerifiedCount}
                </strong>{' '}
                筆
              </span>
            </span>
            <span className="text-[#C5B293] castle:text-[#584875] xianxia:text-[#3E6A7D]" aria-hidden="true">
              ｜
            </span>
            <span>
              涵蓋{' '}
              <strong
                data-testid="coverage-counties-count"
                className="font-mono font-bold text-[#332419] tabular-nums castle:text-[#FFF3D1] xianxia:text-[#EFF6F6]"
              >
                {coverageStats.countiesCount}
              </strong>{' '}
              縣市
            </span>
          </div>
        </div>

        <a
          href={githubIssueUrl}
          target="_blank"
          rel="noopener noreferrer"
          data-testid="github-submit-event-link"
          className="inline-flex items-center gap-1.5 self-start rounded-lg border border-[#B68438]/80 bg-gradient-to-b from-[#FBF0D6] to-[#EFE0BE] px-3 py-1.5 text-[0.8125rem] font-semibold text-[#4A2E0D] shadow-2xs transition-colors hover:from-[#FFF6E2] hover:to-[#F3E3BD] whitespace-nowrap shrink-0 sm:self-center castle:border-[#C9A66B]/80 castle:from-[#2C2042] castle:to-[#1E1630] castle:text-[#F4D99B] castle:hover:border-[#E8C984] xianxia:border-[#D8B872]/80 xianxia:from-[#1E4457] xianxia:to-[#152F3E] xianxia:text-[#F2C96B] xianxia:hover:border-[#F2C96B]"
        >
          <FilePenLine className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>發現遺漏？附新聞連結協助補登</span>
          <ExternalLink className="h-3 w-3 shrink-0 opacity-75" aria-hidden="true" />
        </a>
      </div>

      {/* =====================================================================
          CARD 1: Header, Metric Toggle, Opt-in Party Band Switch & Filters
      ===================================================================== */}
      <section className="desk-cardstock max-w-full overflow-hidden rounded-xl p-4">
        <div className="space-y-3 border-b border-[#DFD1B8] pb-3.5 castle:border-[#3D3155] xianxia:border-[#224254]">
          {/* Row 1: Title + Subtitle */}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="inline-flex items-center gap-1.5 font-serif text-base font-bold text-[#332419] castle:text-[#F2D591] xianxia:text-[#F2C96B]">
                <Scale
                  className="h-4 w-4 shrink-0 text-[#9A3412] castle:text-[#E5C17A] xianxia:text-[#F2C96B]"
                  aria-hidden="true"
                />
                <span>{selectedCounty} · 環團空污發聲與空品編年史（2014–2030）</span>
              </h2>
              {IS_HISTORY_SEED ? <SeedDataBadge label="空品數字為示範資料" /> : null}
              <span className="rounded-md border border-[#D4C4A8] bg-[#F5ECDB] px-2 py-0.5 font-mono text-[0.8125rem] font-semibold text-[#5C4B3B] tabular-nums whitespace-nowrap castle:border-[#4E4068] castle:bg-[#231B36] castle:text-[#D9C8EE] xianxia:border-[#2E5466] xianxia:bg-[#10222E] xianxia:text-[#CBE0E3]">
                符合篩選 {filteredEvents.length} 筆
              </span>
            </div>
            <p className="mt-1 text-left text-sm leading-relaxed text-[#6D5C4B] castle:text-[#BEB2D1] xianxia:text-[#B9D3D6]">
              並置空品曲線、法定任期與公民環團發聲，只呈現公開數據與新聞出處。
            </p>
          </div>

          {/* Row 2: County Picker + Opt-in Party Bands Toggle + Curve Metric Switch */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 text-[0.8125rem] text-[#5C4B3B] castle:text-[#C5B8D4] xianxia:text-[#CBE0E3]">
                <span className="whitespace-nowrap">切換縣市：</span>
                <select
                  aria-label="選擇編年史檢視縣市"
                  data-testid="chronicle-county-select"
                  value={selectedCounty}
                  onChange={(e) => {
                    onSelectCounty(e.target.value);
                    setSelectedEventId(null);
                    setHoveredEventId(null);
                  }}
                  className="rounded-lg border border-[#CFC0A5] bg-[#FFFBF2] px-2.5 py-1.5 font-serif text-[0.8125rem] font-semibold text-[#332419] focus:border-[#9A3412] focus:outline-none castle:border-[#5D4C7A] castle:bg-[#191426] castle:text-[#F0E8D8] castle:focus:border-[#D8B878] xianxia:border-[#2E5466] xianxia:bg-[#10222E] xianxia:text-[#EFF6F6] xianxia:focus:border-[#D8B872]"
                >
                  {Object.keys(TERMS_AGGREGATE.counties).map((name) => {
                    const cnt = eventCountByCounty[name] ?? 0;
                    return (
                      <option key={name} value={name}>
                        {cnt > 0 ? `${name}（${cnt} 筆）` : name}
                      </option>
                    );
                  })}
                </select>
              </label>

              {/* Opt-In Party Band Toggle — STRICTLY OFF BY DEFAULT */}
              <button
                type="button"
                onClick={() => setShowPartyBands((prev) => !prev)}
                aria-pressed={showPartyBands}
                data-testid="toggle-party-bands-btn"
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[0.8125rem] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  showPartyBands
                    ? 'border-[#352418] bg-[#352418] text-[#FCEAC6] shadow-xs castle:border-[#C9A66B] castle:bg-[#3A2857] castle:text-[#F6E2B3] storybook:border-[#4E6B58] storybook:bg-[#4E6B58] storybook:text-[#FDF9F0] wuxia:border-[#1F2426] wuxia:bg-[#1F2426] wuxia:text-[#FAF6EE] xianxia:border-[#D8B872]/80 xianxia:bg-[#1E4457] xianxia:text-[#F2C96B]'
                    : 'border-[#CFC0A5] bg-[#FFFBF2] text-[#4E3E30] hover:bg-[#EFE5D3] castle:border-[#4E4068] castle:bg-[#1A1428] castle:text-[#CFC3DF] castle:hover:bg-[#271F3B] storybook:border-[#C9B9A6] storybook:bg-[#FDF9F0] storybook:text-[#3D2E25] storybook:hover:bg-[#EFE7D8] wuxia:border-[#C5BBA8] wuxia:bg-[#FAF6EE] wuxia:text-[#1F2426] wuxia:hover:bg-[#ECE4D5] xianxia:border-[#2E5466] xianxia:bg-[#10222E] xianxia:text-[#CBE0E3] xianxia:hover:bg-[#173242]'
                }`}
              >
                <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>顯示執政政黨色帶</span>
                <span
                  className={`rounded px-1 py-0.5 font-mono text-[0.8125rem] leading-none ${
                    showPartyBands
                      ? 'bg-[#FCEAC6]/20 text-[#FCEAC6] castle:bg-[#F6E2B3]/20 castle:text-[#F6E2B3] storybook:bg-[#FDF9F0]/20 storybook:text-[#FDF9F0] wuxia:bg-[#FAF6EE]/20 wuxia:text-[#FAF6EE] xianxia:bg-[#F2C96B]/20 xianxia:text-[#F2C96B]'
                      : 'bg-[#E5D9C3] text-[#6D5C4B] castle:bg-[#2B2240] castle:text-[#A89BB8] storybook:bg-[#EFE7D8] storybook:text-[#635044] wuxia:bg-[#E9E1D2] wuxia:text-[#4A5357] xianxia:bg-[#1B3A4B] xianxia:text-[#9EC2C7]'
                  }`}
                >
                  {showPartyBands ? '已開啟' : '預設關'}
                </span>
              </button>
            </div>

            <div
              className="inline-flex rounded-lg border border-[#D4C4A8] bg-[#ECE2CE] p-0.5 castle:border-[#4A3C63] castle:bg-[#141020] storybook:border-[#C9B9A6] storybook:bg-[#EFE7D8] wuxia:border-[#C5BBA8] wuxia:bg-[#E9E1D2] xianxia:border-[#2E5466] xianxia:bg-[#0E1E29]"
              role="group"
              aria-label="切換編年史曲線指標"
              data-testid="chronicle-metric-switch"
            >
              <button
                type="button"
                onClick={() => setMetricMode('pm25')}
                aria-pressed={metricMode === 'pm25'}
                data-testid="chronicle-metric-pm25"
                className={`rounded-md px-2.5 py-1 text-[0.8125rem] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  metricMode === 'pm25'
                    ? 'bg-[#352418] text-[#FCEAC6] shadow-xs castle:border castle:border-[#C9A66B]/80 castle:bg-[#3A2857] castle:text-[#F6E2B3] storybook:bg-[#4E6B58] storybook:text-[#FDF9F0] wuxia:bg-[#1F2426] wuxia:text-[#FAF6EE] xianxia:border xianxia:border-[#D8B872]/80 xianxia:bg-[#1E4457] xianxia:text-[#F2C96B]'
                    : 'text-[#5C4B3B] hover:text-[#332419] castle:text-[#AEA1C4] castle:hover:text-[#F0E8D8] storybook:text-[#635044] storybook:hover:text-[#3D2E25] wuxia:text-[#4A5357] wuxia:hover:text-[#1F2426] xianxia:text-[#B9D3D6] xianxia:hover:text-[#EFF6F6]'
                }`}
              >
                逐月 PM2.5 (µg/m³)
              </button>
              <button
                type="button"
                onClick={() => setMetricMode('over100')}
                aria-pressed={metricMode === 'over100'}
                data-testid="chronicle-metric-over100"
                className={`rounded-md px-2.5 py-1 text-[0.8125rem] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  metricMode === 'over100'
                    ? 'bg-[#352418] text-[#FCEAC6] shadow-xs castle:border castle:border-[#C9A66B]/80 castle:bg-[#3A2857] castle:text-[#F6E2B3] storybook:bg-[#4E6B58] storybook:text-[#FDF9F0] wuxia:bg-[#1F2426] wuxia:text-[#FAF6EE] xianxia:border xianxia:border-[#D8B872]/80 xianxia:bg-[#1E4457] xianxia:text-[#F2C96B]'
                    : 'text-[#5C4B3B] hover:text-[#332419] castle:text-[#AEA1C4] castle:hover:text-[#F0E8D8] storybook:text-[#635044] storybook:hover:text-[#3D2E25] wuxia:text-[#4A5357] wuxia:hover:text-[#1F2426] xianxia:text-[#B9D3D6] xianxia:hover:text-[#EFF6F6]'
                }`}
              >
                AQI &gt; 100 不良天數
              </button>
            </div>
          </div>
        </div>

        {/* Representative County Quick Chips */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5 border-b border-[#E6DAC4] pb-3 castle:border-[#3D3155] storybook:border-[#D6C8B6] wuxia:border-[#D4CBB8] xianxia:border-[#224254]">
          <span className="text-[0.8125rem] font-medium text-[#6D5C4B] whitespace-nowrap castle:text-[#B5A8C7] storybook:text-[#635044] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
            代表縣市快選：
          </span>
          {REPRESENTATIVE_COUNTIES.map((county) => {
            const active = selectedCounty === county;
            const cnt = eventCountByCounty[county] ?? 0;
            return (
              <button
                key={county}
                type="button"
                onClick={() => {
                  onSelectCounty(county);
                  setSelectedEventId(null);
                  setHoveredEventId(null);
                }}
                aria-pressed={active}
                data-testid={`chronicle-quick-county-${county}`}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[0.8125rem] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#352418] text-[#FCEAC6] castle:border castle:border-[#C9A66B]/75 castle:bg-[#3A2857] castle:text-[#F6E2B3] storybook:bg-[#4E6B58] storybook:text-[#FDF9F0] wuxia:bg-[#1F2426] wuxia:text-[#FAF6EE] xianxia:border xianxia:border-[#D8B872]/80 xianxia:bg-[#1E4457] xianxia:text-[#F2C96B]'
                    : 'border border-[#D6C7AD] bg-[#FFFBF2] text-[#4E3E30] hover:bg-[#EFE5D3] castle:border-[#4A3C63] castle:bg-[#191426] castle:text-[#CFC3DF] castle:hover:bg-[#261E3A] storybook:border-[#C9B9A6] storybook:bg-[#FDF9F0] storybook:text-[#3D2E25] storybook:hover:bg-[#EFE7D8] wuxia:border-[#C5BBA8] wuxia:bg-[#FAF6EE] wuxia:text-[#1F2426] wuxia:hover:bg-[#ECE4D5] xianxia:border-[#2E5466] xianxia:bg-[#10222E] xianxia:text-[#CBE0E3] xianxia:hover:bg-[#173242]'
                }`}
              >
                <span>{county}</span>
                <span className="font-mono text-[0.8125rem] opacity-80">{cnt}</span>
              </button>
            );
          })}
        </div>

        {/* Multi-Dimensional Filter Controls (Group, Target, Event Type, Pre-Election 90d) */}
        <div
          className="mt-3 flex flex-wrap items-center gap-2.5"
          data-testid="chronicle-filter-bar"
        >
          <span className="inline-flex items-center gap-1 text-[0.8125rem] font-semibold text-[#4E3E30] whitespace-nowrap castle:text-[#E5D5F2] xianxia:text-[#EFF6F6]">
            <Filter className="h-3.5 w-3.5 text-[#9A3412] castle:text-[#E5C17A] xianxia:text-[#F2C96B]" aria-hidden="true" />
            <span>條件篩選：</span>
          </span>

          {/* Specific NGO Group */}
          <label className="inline-flex items-center gap-1.5 text-[0.8125rem] text-[#5C4B3B] castle:text-[#C5B8D4] xianxia:text-[#CBE0E3]">
            <span className="whitespace-nowrap">環團</span>
            <select
              aria-label="依特定環團名稱篩選"
              data-testid="filter-group-select"
              value={effectiveGroup}
              onChange={(e) => setSelectedGroup(e.target.value)}
              className="max-w-[240px] rounded-lg border border-[#CFC0A5] bg-[#FFFBF2] px-2 py-1 text-[0.8125rem] text-[#332419] focus:border-[#9A3412] focus:outline-none castle:border-[#4E4068] castle:bg-[#191426] castle:text-[#F0E8D8] xianxia:border-[#2E5466] xianxia:bg-[#10222E] xianxia:text-[#EFF6F6]"
            >
              <option value="all">
                全部環保團體（本縣市 {eventCountByCounty[selectedCounty] ?? 0} 筆）
              </option>
              {countyGroupCounts.map((g) => (
                <option key={g.name} value={g.name}>
                  {g.name}（{g.count} 筆）
                </option>
              ))}
            </select>
          </label>

          {/* Target Audience */}
          <label className="inline-flex items-center gap-1.5 text-[0.8125rem] text-[#5C4B3B] castle:text-[#C5B8D4] xianxia:text-[#CBE0E3]">
            <span className="whitespace-nowrap">訴求對象</span>
            <select
              aria-label="依訴求對象篩選"
              data-testid="filter-target-select"
              value={selectedTarget}
              onChange={(e) => setSelectedTarget(e.target.value as AdvocacyTarget | 'all')}
              className="rounded-lg border border-[#CFC0A5] bg-[#FFFBF2] px-2 py-1 text-[0.8125rem] text-[#332419] focus:border-[#9A3412] focus:outline-none castle:border-[#4E4068] castle:bg-[#191426] castle:text-[#F0E8D8] xianxia:border-[#2E5466] xianxia:bg-[#10222E] xianxia:text-[#EFF6F6]"
            >
              {TARGET_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          {/* Event Type */}
          <label className="inline-flex items-center gap-1.5 text-[0.8125rem] text-[#5C4B3B] castle:text-[#C5B8D4] xianxia:text-[#CBE0E3]">
            <span className="whitespace-nowrap">行動類型</span>
            <select
              aria-label="依事件類型篩選"
              data-testid="filter-type-select"
              value={selectedEventType}
              onChange={(e) => setSelectedEventType(e.target.value as AdvocacyEventType | 'all')}
              className="rounded-lg border border-[#CFC0A5] bg-[#FFFBF2] px-2 py-1 text-[0.8125rem] text-[#332419] focus:border-[#9A3412] focus:outline-none castle:border-[#4E4068] castle:bg-[#191426] castle:text-[#F0E8D8] xianxia:border-[#2E5466] xianxia:bg-[#10222E] xianxia:text-[#EFF6F6]"
            >
              {EVENT_TYPE_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          {/* Pre-Election 90-day Toggle Group */}
          <div
            className="inline-flex rounded-lg border border-[#D4C4A8] bg-[#ECE2CE] p-0.5 castle:border-[#4A3C63] castle:bg-[#141020] xianxia:border-[#2E5466] xianxia:bg-[#0E1E29]"
            role="group"
            aria-label="選前 90 天篩選"
            data-testid="filter-preelection-group"
          >
            {PRE_ELECTION_OPTIONS.map((opt) => {
              const active = preElectionMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPreElectionMode(opt.id)}
                  aria-pressed={active}
                  data-testid={`filter-preelection-${opt.id}`}
                  className={`rounded-md px-2 py-1 text-[0.8125rem] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#352418] text-[#FCEAC6] castle:bg-[#3A2857] castle:text-[#F6E2B3] xianxia:bg-[#1E4457] xianxia:text-[#F2C96B]'
                      : 'text-[#5C4B3B] hover:text-[#332419] castle:text-[#AEA1C4] castle:hover:text-[#F0E8D8] xianxia:text-[#B9D3D6] xianxia:hover:text-[#EFF6F6]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {hasActiveFilter ? (
            <button
              type="button"
              onClick={resetFilters}
              data-testid="chronicle-reset-filters-btn"
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[0.8125rem] font-medium text-[#9A3412] hover:underline whitespace-nowrap shrink-0 castle:text-[#E8C984] xianxia:text-[#F2C96B]"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>清除篩選</span>
            </button>
          ) : null}
        </div>
      </section>

      {/* =====================================================================
          CARD 2: 3-in-1 Chronicle Timeline Chart (2014/12 ~ 2026/12)
      ===================================================================== */}
      <section
        className="desk-cardstock max-w-full overflow-hidden rounded-xl p-4"
        data-testid="chronicle-timeline-card"
      >
        {/* Synchronized Top Readout & Legend Row */}
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-[0.8125rem]">
          <div className="flex flex-wrap items-center gap-3 text-[0.8125rem] text-[#5C4B3B] castle:text-[#C5B8D4] xianxia:text-[#B9D3D6]">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#332419] castle:text-[#F2D591] xianxia:text-[#F2C96B]">
              <span
                className="inline-block h-0.5 w-4 rounded-full"
                style={{ backgroundColor: countyLineColor }}
              />
              <span>
                {selectedCounty} {metricMode === 'pm25' ? '逐月 PM2.5' : '逐月 AQI>100 天數'}
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="inline-block h-0.5 w-4 border-t-2 border-dashed"
                style={{ borderColor: nationalLineColor }}
              />
              <span>全臺同期平均基準</span>
            </span>
            <span className="inline-flex items-center gap-2.5 border-l border-[#D8C8AE] pl-2.5 castle:border-[#4A3C63] xianxia:border-[#2E5466]">
              {(['protest', 'press', 'hearing'] as AdvocacyEventType[]).map((t) => {
                const meta = ADVOCACY_EVENT_TYPE_META[t];
                const dotColor = isCastle || isXianxia ? meta.castleColor : meta.paperColor;
                return (
                  <span key={t} className="inline-flex items-center gap-1">
                    <span
                      className="inline-block h-2.5 w-2.5 rounded-full border border-white/60"
                      style={{ backgroundColor: dotColor }}
                    />
                    <span>{meta.shortLabel}</span>
                  </span>
                );
              })}
            </span>
          </div>

          <div
            className="min-h-[20px] font-mono text-[0.8125rem] text-[#5C4B3B] tabular-nums castle:text-[#DFD2EE] xianxia:text-[#CBE0E3]"
            data-testid="chronicle-hover-readout"
          >
            {previewMarker ? (
              <span>
                {previewMarker.event.date.replace(/-/g, '/')} ·{' '}
                <strong className="font-sans text-[#332419] castle:text-[#F6E2B3] xianxia:text-[#F2C96B]">
                  {previewMarker.event.title.slice(0, 26)}
                  {previewMarker.event.title.length > 26 ? '…' : ''}
                </strong>{' '}
                ·{' '}
                {previewMarker.metricVal === null
                  ? '該月尚無空品統計'
                  : metricMode === 'pm25'
                    ? `PM2.5 ${previewMarker.metricVal} µg/m³`
                    : `${previewMarker.metricVal} 天/月`}
              </span>
            ) : (
              <span>點擊時間軸事件標記可展開事實查核手札卡</span>
            )}
          </div>
        </div>

        {/* Responsive Vector SVG Timeline (Zero feGaussianBlur, multi-theme crisp contrast) */}
        <div className="w-full overflow-x-auto">
          <svg
            viewBox={`0 0 ${svgW} ${svgH}`}
            className="h-auto w-full min-w-[640px]"
            role="img"
            aria-label={`${selectedCounty} 2014 年起空品變化與環團發聲編年史時間軸，2026 至 2030 新任期資料累積中`}
            data-testid="chronicle-timeline-svg"
          >
            {/* Plot Frame */}
            <rect
              x={padL}
              y={padT}
              width={plotW}
              height={plotH}
              rx="6"
              fill={isCastle ? '#120E1D' : isStorybook ? '#FAF5EB' : isWuxia ? '#FAF6EE' : isXianxia ? '#0E1E29' : '#FCF8F0'}
              stroke={isCastle ? '#4E4068' : isStorybook ? '#C9B9A6' : isWuxia ? '#C5BBA8' : isXianxia ? '#2E5466' : '#DACBB2'}
              strokeWidth="1"
            />

            {/* Background Bands: Neutral Statutory Terms (DEFAULT) OR Opt-in Governing Party Bands */}
            {showPartyBands
              ? partySegments.map((seg, idx) => {
                  const x1 = padL + dateToTimelineFraction(seg.start, timelineEndIso) * plotW;
                  const x2 = padL + dateToTimelineFraction(seg.end, timelineEndIso) * plotW;
                  const segW = Math.max(0, x2 - x1);
                  const meta = GOVERNING_PARTY_META[seg.party];
                  return (
                    <g key={`${seg.start}-${idx}`} data-testid="timeline-party-band">
                      <rect
                        x={x1}
                        y={padT}
                        width={segW}
                        height={plotH}
                        fill={isCastle || isXianxia ? meta.castleFill : meta.paperFill}
                      />
                      {segW > 56 ? (
                        <text
                          x={x1 + segW / 2}
                          y={padT + 15}
                          textAnchor="middle"
                          fontSize="11"
                          fontWeight="600"
                          fill={isCastle ? '#E2D6EE' : isXianxia ? '#CBE0E3' : '#4E3E30'}
                        >
                          {meta.label}
                          {seg.note ? `（${seg.note}）` : ''}
                        </text>
                      ) : null}
                    </g>
                  );
                })
              : TERM_BANDS_META.map((term, idx) => {
                  const x1 = padL + dateToTimelineFraction(term.start, timelineEndIso) * plotW;
                  const x2 = padL + dateToTimelineFraction(term.end, timelineEndIso) * plotW;
                  const w = Math.max(0, x2 - x1);
                  const neutralFill = isCastle
                    ? idx === 1
                      ? 'rgba(139, 114, 179, 0.08)'
                      : 'rgba(255, 255, 255, 0.015)'
                    : isXianxia
                      ? idx === 1
                        ? 'rgba(71, 184, 155, 0.09)'
                        : 'rgba(255, 255, 255, 0.015)'
                      : idx === 1
                        ? 'rgba(182, 152, 108, 0.10)'
                        : 'rgba(255, 250, 240, 0.35)';
                  return (
                    <g key={term.termId} data-testid="timeline-neutral-band">
                      <rect x={x1} y={padT} width={w} height={plotH} fill={neutralFill} />
                      <text
                        x={x1 + w / 2}
                        y={padT + 15}
                        textAnchor="middle"
                        fontSize="11"
                        fontWeight="600"
                        fill={isCastle ? '#B9ACC9' : isXianxia ? '#B9D3D6' : '#73614F'}
                      >
                        {term.label}
                      </text>
                    </g>
                  );
                })}

            {/* 進行中的新任期：斜紋底、不畫曲線，政黨色帶開啟時也不沿用上一屆 */}
            <g data-testid="timeline-accumulating-band">
              <defs>
                <pattern
                  id="accumulating-term-hatch"
                  width="7"
                  height="7"
                  patternUnits="userSpaceOnUse"
                  patternTransform="rotate(45)"
                >
                  <line
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="7"
                    stroke={isCastle ? '#4E4068' : isXianxia ? '#2E5466' : '#DCCBAE'}
                    strokeWidth="2"
                  />
                </pattern>
              </defs>
              <rect
                x={accumulatingX}
                y={padT}
                width={padL + plotW - accumulatingX}
                height={plotH}
                fill="url(#accumulating-term-hatch)"
                opacity="0.6"
              />
              {['2026–30', '新任期', '累積中'].map((line, i) => (
                <text
                  key={line}
                  x={(accumulatingX + padL + plotW) / 2}
                  y={padT + 16 + i * 15}
                  textAnchor="middle"
                  fontSize="11.5"
                  fontWeight="700"
                  fill={isCastle ? '#F2D591' : isXianxia ? '#F2C96B' : '#5C3A0C'}
                >
                  {line}
                </text>
              ))}
              {latestObservedDate ? (
                <>
                  <line
                    x1={latestX}
                    y1={padT - 6}
                    x2={latestX}
                    y2={padT + plotH}
                    stroke={isCastle ? '#F4B266' : isXianxia ? '#7CE0C3' : '#9A3412'}
                    strokeWidth="1.6"
                  />
                  <text
                    x={Math.min(latestX, svgW - 52)}
                    y={padT - 11}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="700"
                    fill={isCastle ? '#F4B266' : isXianxia ? '#7CE0C3' : '#9A3412'}
                  >
                    最新觀測 {latestObservedDate.slice(5).replace('-', '/')}
                  </text>
                </>
              ) : null}
            </g>

            {/* Term Boundary Vertical Dividers (2018-12-25, 2022-12-25 & 2026-12-25) */}
            {['2018-12-25', '2022-12-25', ACCUMULATING_TERM.start].map((iso) => {
              const bx = padL + dateToTimelineFraction(iso, timelineEndIso) * plotW;
              return (
                <line
                  key={iso}
                  x1={bx}
                  y1={padT}
                  x2={bx}
                  y2={padT + plotH}
                  stroke={isCastle ? '#6A588A' : isXianxia ? '#3E6A7D' : '#CBBAA0'}
                  strokeWidth="1.2"
                  strokeDasharray="4 3"
                />
              );
            })}

            {/* Horizontal Gridlines & Y-Axis Labels */}
            {yTicks.map((tick) => {
              const y = padT + plotH - (tick / maxVal) * plotH;
              return (
                <g key={tick}>
                  <line
                    x1={padL}
                    y1={y}
                    x2={padL + plotW}
                    y2={y}
                    stroke={isCastle ? '#2C2242' : isXianxia ? '#224254' : '#E7DCC8'}
                    strokeWidth="0.8"
                  />
                  <text
                    x={padL - 7}
                    y={y + 3.5}
                    textAnchor="end"
                    fontSize="11"
                    fontFamily="monospace"
                    fill={isCastle ? '#B8ACC9' : isXianxia ? '#B9D3D6' : '#7A6855'}
                  >
                    {tick}
                  </text>
                </g>
              );
            })}

            {/* Y-Axis Unit Label */}
            <text
              x={padL}
              y={padT - 10}
              fontSize="11"
              fontFamily="monospace"
              fill={isCastle ? '#D8B878' : isXianxia ? '#F2C96B' : '#6D5C4B'}
            >
              {metricMode === 'pm25' ? 'PM2.5 (µg/m³)' : '不良天數 (天/月)'}
            </text>

            {/* Area Wash Under County Curve */}
            {areaPath ? <path d={areaPath} fill={countyAreaColor} /> : null}

            {/* National Baseline Dashed Reference Line */}
            {nationalPath ? (
              <path
                d={nationalPath}
                fill="none"
                stroke={nationalLineColor}
                strokeWidth="1.4"
                strokeDasharray="5 4"
                opacity="0.85"
              />
            ) : null}

            {/* County Primary Air Quality Curve */}
            {countyPath ? (
              <path
                d={countyPath}
                fill="none"
                stroke={countyLineColor}
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ) : null}

            {/* X-Axis Year Ticks */}
            {yearsTicks.map((yr) => {
              const x = padL + dateToTimelineFraction(`${yr}-01-01`, timelineEndIso) * plotW;
              return (
                <g key={yr}>
                  <line
                    x1={x}
                    y1={padT + plotH}
                    x2={x}
                    y2={padT + plotH + 4}
                    stroke={isCastle ? '#635382' : isXianxia ? '#3E6A7D' : '#BBA88C'}
                    strokeWidth="1"
                  />
                  <text
                    x={x}
                    y={svgH - 12}
                    textAnchor="middle"
                    fontSize="11"
                    fontFamily="monospace"
                    fill={isCastle ? '#C4B7D6' : isXianxia ? '#B9D3D6' : '#5E4E3E'}
                  >
                    {yr}
                  </text>
                </g>
              );
            })}

            {/* Pinned Advocacy Event Markers */}
            {positionedMarkers.map(({ event, x, curveY, pinY, metricVal }) => {
              const isSelected = activeEvent?.id === event.id;
              const isHovered = hoveredEvent?.id === event.id;
              const meta = ADVOCACY_EVENT_TYPE_META[event.eventType];
              const fillColor = isCastle || isXianxia ? meta.castleColor : meta.paperColor;
              const strokeRing = isCastle ? '#120E1D' : isXianxia ? '#0E1E29' : '#FFFBF2';

              return (
                <g
                  key={event.id}
                  data-testid={`timeline-event-pin-${event.id}`}
                  role="button"
                  tabIndex={0}
                  aria-label={`${event.date} ${event.title}`}
                  onClick={() => setSelectedEventId(event.id)}
                  onMouseEnter={() => setHoveredEventId(event.id)}
                  onMouseLeave={() => setHoveredEventId(null)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedEventId(event.id);
                    }
                  }}
                  className="cursor-pointer focus:outline-none"
                >
                  {/* 該月沒有空品統計時不畫連線與資料點，避免被看成數值為 0 */}
                  {metricVal !== null ? (
                    <>
                      <line
                        x1={x}
                        y1={pinY + 9}
                        x2={x}
                        y2={curveY}
                        stroke={fillColor}
                        strokeWidth={isSelected ? 2 : 1.3}
                        strokeDasharray={isSelected ? undefined : '2 2'}
                        opacity={isSelected || isHovered ? 1 : 0.8}
                      />
                      <circle
                        cx={x}
                        cy={curveY}
                        r={isSelected ? 4 : 2.8}
                        fill={fillColor}
                        stroke={strokeRing}
                        strokeWidth="1.1"
                      />
                    </>
                  ) : null}

                  {/* Outer selection halo */}
                  {isSelected || isHovered ? (
                    <circle
                      cx={x}
                      cy={pinY}
                      r={14}
                      fill="none"
                      stroke={fillColor}
                      strokeWidth="1.8"
                      opacity="0.7"
                    />
                  ) : null}

                  {/* Distinct vector badge shape by eventType */}
                  {event.eventType === 'protest' ? (
                    <circle
                      cx={x}
                      cy={pinY}
                      r={10}
                      fill={fillColor}
                      stroke={strokeRing}
                      strokeWidth="1.8"
                    />
                  ) : event.eventType === 'press' ? (
                    <rect
                      x={x - 9.5}
                      y={pinY - 9.5}
                      width={19}
                      height={19}
                      rx="4.5"
                      fill={fillColor}
                      stroke={strokeRing}
                      strokeWidth="1.8"
                    />
                  ) : (
                    <polygon
                      points={`${x},${pinY - 11.5} ${x + 11.5},${pinY} ${x},${pinY + 11.5} ${x - 11.5},${pinY}`}
                      fill={fillColor}
                      stroke={strokeRing}
                      strokeWidth="1.8"
                    />
                  )}

                  {/* Crisp single-character Taiwanese category cue inside pin */}
                  <text
                    x={x}
                    y={pinY + 4}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="700"
                    fill={isCastle ? '#140E21' : isXianxia ? '#0E1E29' : '#FFFDF8'}
                    className="pointer-events-none select-none"
                  >
                    {event.eventType === 'protest' ? '遊' : event.eventType === 'press' ? '記' : '評'}
                  </text>

                  {/* Pre-election 90-day subtle top corner indicator dot */}
                  {event.isPreElection ? (
                    <circle
                      cx={x + 8.5}
                      cy={pinY - 8.5}
                      r={3.2}
                      fill={isCastle ? '#FDE047' : isXianxia ? '#F2C96B' : '#D97706'}
                      stroke={strokeRing}
                      strokeWidth="1"
                    />
                  ) : null}
                </g>
              );
            })}
          </svg>
        </div>

        {/* Party Band Legend (ONLY shown when user turns ON party bands) */}
        {showPartyBands ? (
          <div
            className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#DFD1B8] bg-[#F7EFE0] px-3 py-2 text-[0.8125rem] text-[#5C4B3B] castle:border-[#4A3C63] castle:bg-[#171226] castle:text-[#C8B9DC] xianxia:border-[#2E5466] xianxia:bg-[#10222E] xianxia:text-[#CBE0E3]"
            data-testid="party-band-legend"
          >
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-semibold text-[#332419] castle:text-[#F2D591] xianxia:text-[#F2C96B]">
                執政政黨色帶圖例（{selectedCounty}）：
              </span>
              {distinctPartiesInCounty.map((code) => {
                const meta = GOVERNING_PARTY_META[code];
                return (
                  <span key={code} className="inline-flex items-center gap-1.5">
                    <span
                      className="inline-block h-2.5 w-2.5 rounded-xs"
                      style={{ backgroundColor: meta.dotColor }}
                    />
                    <span>{meta.label}</span>
                  </span>
                );
              })}
            </div>
            <span className="text-[0.8125rem] text-[#7A6855] castle:text-[#9C8EB4] xianxia:text-[#9EC2C7]">
              含中途補選／代理或任內黨籍變更之客觀日期切分；2026 年底起的新任期待官方名錄查證後補上
            </span>
          </div>
        ) : (
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[0.8125rem] text-[#7A6855] castle:text-[#9C8EB4] xianxia:text-[#9EC2C7]">
            <span>
              空品曲線到 {lastSeriesMonth}，之後的事件只標示日期。右上黃點代表投票日前 90 天內。
            </span>
            <span>點擊標記（遊＝遊行、記＝記者會、評＝環評公聽會）檢視完整事實查核</span>
          </div>
        )}

        {/* Quick Horizontal Selectable Event Pill Strip (for effortless browsing & mobile) */}
        {filteredEvents.length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-1.5 border-t border-[#E6DAC4] pt-3 castle:border-[#3D3155] xianxia:border-[#224254]">
            {filteredEvents.map((ev) => {
              const selected = activeEvent?.id === ev.id;
              const meta = ADVOCACY_EVENT_TYPE_META[ev.eventType];
              return (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => setSelectedEventId(ev.id)}
                  onMouseEnter={() => setHoveredEventId(ev.id)}
                  onMouseLeave={() => setHoveredEventId(null)}
                  data-testid={`chronicle-event-chip-${ev.id}`}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[0.8125rem] transition-colors ${
                    selected
                      ? 'border-[#352418] bg-[#352418] font-semibold text-[#FCEAC6] shadow-xs castle:border-[#C9A66B] castle:bg-[#3A2857] castle:text-[#F6E2B3] storybook:border-[#4E6B58] storybook:bg-[#4E6B58] storybook:text-[#FDF9F0] wuxia:border-[#1F2426] wuxia:bg-[#1F2426] wuxia:text-[#FAF6EE] xianxia:border-[#D8B872]/80 xianxia:bg-[#1E4457] xianxia:text-[#F2C96B]'
                      : 'border-[#D8C8AE] bg-[#FFFBF2] text-[#4E3E30] hover:bg-[#F3E9D6] castle:border-[#4A3C63] castle:bg-[#191426] castle:text-[#CFC3DF] castle:hover:bg-[#251D38] storybook:border-[#C9B9A6] storybook:bg-[#FDF9F0] storybook:text-[#3D2E25] storybook:hover:bg-[#EFE7D8] wuxia:border-[#C5BBA8] wuxia:bg-[#FAF6EE] wuxia:text-[#1F2426] wuxia:hover:bg-[#ECE4D5] xianxia:border-[#2E5466] xianxia:bg-[#10222E] xianxia:text-[#CBE0E3] xianxia:hover:bg-[#173242]'
                  }`}
                >
                  <span
                    className="h-2 w-2 rounded-full shrink-0"
                    style={{ backgroundColor: isCastle || isXianxia ? meta.castleColor : meta.paperColor }}
                  />
                  <span className="font-mono text-[0.8125rem] tabular-nums opacity-85">
                    {ev.date.slice(0, 7)}
                  </span>
                  <span className="max-w-[190px] truncate">{ev.title}</span>
                </button>
              );
            })}
          </div>
        ) : null}
      </section>

      {/* =====================================================================
          CARD 3: Event Fact-Check Journal Card (with Automatic Air Quality Cross-Ref)
      ===================================================================== */}
      <section
        className="desk-cardstock max-w-full overflow-hidden rounded-xl p-4 sm:p-5"
        data-testid="event-factcheck-card"
      >
        {activeEvent && activeCrossRef ? (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.12fr)_minmax(0,1fr)]">
            {/* Left Column: Verified Event Metadata, NGOs, Targets & External News Source */}
            <div className="min-w-0 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-md border border-[#D4C4A8] bg-[#F5ECDB] px-2 py-0.5 font-mono text-[0.8125rem] font-bold text-[#332419] tabular-nums castle:border-[#4E4068] castle:bg-[#231B36] castle:text-[#F6E2B3] xianxia:border-[#2E5466] xianxia:bg-[#10222E] xianxia:text-[#F2C96B]">
                  <CalendarClock className="h-3.5 w-3.5 text-[#9A3412] castle:text-[#E5C17A] xianxia:text-[#F2C96B]" aria-hidden="true" />
                  {activeEvent.date.replace(/-/g, '/')}
                </span>

                <span
                  className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[0.8125rem] font-semibold"
                  style={{
                    backgroundColor: isCastle || isXianxia
                      ? ADVOCACY_EVENT_TYPE_META[activeEvent.eventType].castleBg
                      : ADVOCACY_EVENT_TYPE_META[activeEvent.eventType].paperBg,
                    color: isCastle || isXianxia
                      ? ADVOCACY_EVENT_TYPE_META[activeEvent.eventType].castleColor
                      : ADVOCACY_EVENT_TYPE_META[activeEvent.eventType].paperColor,
                  }}
                >
                  <EventTypeIcon type={activeEvent.eventType} className="h-3.5 w-3.5" />
                  <span>{ADVOCACY_EVENT_TYPE_META[activeEvent.eventType].label}</span>
                </span>

                <span className="rounded-md border border-[#DFD1B8] bg-[#FFFBF2] px-2 py-0.5 text-[0.8125rem] text-[#6D5C4B] castle:border-[#4A3C63] castle:bg-[#191426] castle:text-[#BEB2D1] xianxia:border-[#2E5466] xianxia:bg-[#10222E] xianxia:text-[#B9D3D6]">
                  {activeCrossRef.termLabel}
                </span>

                {activeEvent.isPreElection ? (
                  <span
                    data-testid="event-preelection-badge"
                    className="inline-flex items-center gap-1 rounded-md border border-[#D97706]/50 bg-[#FEF3C7] px-2 py-0.5 text-[0.8125rem] font-semibold text-[#92400E] castle:border-[#EAB308]/60 castle:bg-[#3A2C12] castle:text-[#FDE047] xianxia:border-[#D8B872]/65 xianxia:bg-[#2F2B1D] xianxia:text-[#F2C96B]"
                  >
                    <span>
                      選前 90 天內
                      {activeCrossRef.electionProximity
                        ? `（距投票日 ${activeCrossRef.electionProximity.days} 天）`
                        : ''}
                    </span>
                  </span>
                ) : (
                  <span className="rounded-md border border-[#DFD1B8] bg-[#FAF4E8] px-2 py-0.5 text-[0.8125rem] text-[#7A6855] castle:border-[#3D3155] castle:bg-[#161224] castle:text-[#9D90B5] xianxia:border-[#224254] xianxia:bg-[#0E1E29] xianxia:text-[#9EC2C7]">
                    非選前 90 天區間
                  </span>
                )}
              </div>

              <div>
                <h3
                  className="font-serif text-lg font-bold leading-snug text-[#332419] castle:text-[#F5EFE2] xianxia:text-[#EFF6F6]"
                  data-testid="factcheck-event-title"
                >
                  {activeEvent.title}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[#4E3E30] castle:text-[#D5C9E2] xianxia:text-[#CBE0E3]">
                  {activeEvent.summary}
                </p>
              </div>

              {/* Participating NGOs (clickable to filter directly by group) */}
              <div className="space-y-2 pt-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 text-[0.8125rem] font-semibold text-[#6D5C4B] castle:text-[#B5A8C7] xianxia:text-[#B9D3D6]">
                    <Users className="h-3.5 w-3.5" aria-hidden="true" />
                    參與環團：
                  </span>
                  {activeEvent.groups.map((grp) => (
                    <button
                      key={grp}
                      type="button"
                      onClick={() => setSelectedGroup(grp === effectiveGroup ? 'all' : grp)}
                      title="點擊可篩選該團體歷次發聲紀錄"
                      className={`rounded-md border px-2 py-0.5 text-[0.8125rem] font-medium transition-colors ${
                        effectiveGroup === grp
                          ? 'border-[#352418] bg-[#352418] text-[#FCEAC6] castle:border-[#C9A66B] castle:bg-[#3A2857] castle:text-[#F6E2B3] xianxia:border-[#D8B872]/80 xianxia:bg-[#1E4457] xianxia:text-[#F2C96B]'
                          : 'border-[#D4C4A8] bg-[#FFFBF2] text-[#332419] hover:border-[#B68438] hover:bg-[#F5ECDB] castle:border-[#4E4068] castle:bg-[#191426] castle:text-[#E5DAF2] castle:hover:border-[#C9A66B] xianxia:border-[#2E5466] xianxia:bg-[#10222E] xianxia:text-[#EFF6F6] xianxia:hover:border-[#D8B872]'
                      }`}
                    >
                      {grp}
                    </button>
                  ))}
                </div>

                {/* Targets */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 text-[0.8125rem] font-semibold text-[#6D5C4B] castle:text-[#B5A8C7] xianxia:text-[#B9D3D6]">
                    <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                    訴求對象：
                  </span>
                  {activeEvent.targets.map((tgt) => (
                    <span
                      key={tgt}
                      className="rounded-md border border-[#CBBBA0] bg-[#F3E9D6] px-2 py-0.5 text-[0.8125rem] font-medium text-[#4A3828] castle:border-[#5D4C7A] castle:bg-[#231B36] castle:text-[#D9C8EE] xianxia:border-[#2E5466] xianxia:bg-[#173242] xianxia:text-[#CBE0E3]"
                    >
                      {ADVOCACY_TARGET_META[tgt].label}
                    </span>
                  ))}
                </div>
              </div>

              {/* Verifiable Original News Link (Dual-Tier: Direct Verified vs. Trusted Media Search) */}
              <div
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#DFD1B8] bg-[#FAF4E8] px-3 py-2 text-[0.8125rem] castle:border-[#4A3C63] castle:bg-[#161124] xianxia:border-[#2E5466] xianxia:bg-[#10222E]"
                data-testid="factcheck-source-bar"
                data-link-verified={activeEvent.linkVerified ? 'true' : 'false'}
              >
                <span className="inline-flex flex-wrap items-center gap-1.5 text-[#5C4B3B] castle:text-[#BEB2D1] xianxia:text-[#B9D3D6]">
                  {activeEvent.linkVerified ? (
                    <ShieldCheck
                      className="h-4 w-4 shrink-0 text-[#2B6649] castle:text-[#5FD9A6] xianxia:text-[#7CE0C3]"
                      aria-hidden="true"
                    />
                  ) : (
                    <Search
                      className="h-4 w-4 shrink-0 text-[#8A5A1A] castle:text-[#E5C17A] xianxia:text-[#F2C96B]"
                      aria-hidden="true"
                    />
                  )}
                  <span>公開新聞出處：</span>
                  <strong className="text-[#332419] castle:text-[#F5EFE2] xianxia:text-[#EFF6F6]">
                    {activeEvent.sourceName}
                  </strong>
                  <span
                    data-testid="factcheck-link-tier-badge"
                    className={
                      activeEvent.linkVerified
                        ? 'rounded border border-[#2B6649]/35 bg-[#E6F4EC] px-1.5 py-0.5 text-[0.8125rem] font-semibold text-[#1F543A] castle:border-[#5FD9A6]/45 castle:bg-[#143328] castle:text-[#7CE8B9] xianxia:border-[#47B89B]/55 xianxia:bg-[#123736] xianxia:text-[#7CE0C3]'
                        : 'rounded border border-[#C8A66E]/60 bg-[#F5EAD2] px-1.5 py-0.5 text-[0.8125rem] font-semibold text-[#6E4912] castle:border-[#8D7142]/60 castle:bg-[#292014] castle:text-[#E8C984] xianxia:border-[#D8B872]/60 xianxia:bg-[#2F2B1D] xianxia:text-[#F2C96B]'
                    }
                  >
                    {activeSource?.kind === 'archive'
                      ? '原文已失效，改連備份'
                      : activeEvent.linkVerified
                        ? '實測直連驗證'
                        : '媒體站內檢索'}
                  </span>
                </span>
                {activeEvent.linkVerified ? (
                  <a
                    href={activeSource?.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="factcheck-source-link"
                    className="inline-flex items-center gap-1 font-semibold text-[#2B6649] hover:underline castle:text-[#5FD9A6] xianxia:text-[#7CE0C3]"
                  >
                    <span>{activeSource?.kind === 'archive' ? '開啟網頁備份' : '開啟原始新聞查證'}</span>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                ) : (
                  <a
                    href={activeSource?.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="factcheck-source-link"
                    className="inline-flex items-center gap-1 rounded-md border border-[#C9B391] bg-[#FFFBF2] px-2 py-0.5 font-semibold text-[#7A3F13] hover:bg-[#F3E7D2] transition-colors castle:border-[#6A5785] castle:bg-[#241B38] castle:text-[#F2D591] castle:hover:bg-[#31244A] xianxia:border-[#D8B872]/70 xianxia:bg-[#1E4457] xianxia:text-[#F2C96B] xianxia:hover:bg-[#245168]"
                  >
                    <Search className="h-3 w-3" aria-hidden="true" />
                    <span>檢索原始公開報導</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                )}
              </div>
            </div>

            {/* Right Column: System Auto Cross-Reference with Real Air Quality */}
            <div
              className="min-w-0 rounded-xl border border-[#D4C4A8] bg-[#FAF3E4] p-3.5 sm:p-4 castle:border-[#4E4068] castle:bg-[#171226] xianxia:border-[#2E5466] xianxia:bg-[#10222E]"
              data-testid="factcheck-auto-crossref"
            >
              <div className="flex items-center justify-between gap-2 border-b border-[#DFD1B8] pb-2 castle:border-[#3D3155] xianxia:border-[#224254]">
                <span className="font-serif text-sm font-bold text-[#332419] castle:text-[#F2D591] xianxia:text-[#F2C96B]">
                  系統自動空品交叉對照
                </span>
                <span className="font-mono text-[0.8125rem] text-[#6D5C4B] tabular-nums castle:text-[#B5A8C7] xianxia:text-[#B9D3D6]">
                  {activeCrossRef.monthKey} 同期觀測
                </span>
              </div>

              {activeCrossRef.hasAirData ? (
                <>
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
                {/* 1. County PM2.5 vs National */}
                <div className="min-w-0 overflow-hidden rounded-lg border border-[#DFD1B8] bg-[#FFFBF2] p-2.5 castle:border-[#4A3C63] castle:bg-[#1F1830] xianxia:border-[#2E5466] xianxia:bg-[#152936]">
                  <div className="truncate text-[0.8125rem] text-[#6D5C4B] castle:text-[#B5A8C7] xianxia:text-[#B9D3D6]">
                    該時期 {selectedCounty} PM2.5
                  </div>
                  <div className="mt-1 flex flex-wrap items-baseline gap-x-1 gap-y-0.5 font-mono tabular-nums">
                    <span className="text-base font-bold text-[#9A3412] whitespace-nowrap castle:text-[#F4B266] xianxia:text-[#F2C96B]">
                      {activeCrossRef.monthPm25.toFixed(1)}
                    </span>
                    <span className="text-[0.8125rem] text-[#7A6855] whitespace-nowrap castle:text-[#A89BB8] xianxia:text-[#9EC2C7]">
                      µg/m³
                    </span>
                  </div>
                  <div className="mt-1 text-[0.8125rem] leading-snug text-[#6D5C4B] castle:text-[#B5A8C7] xianxia:text-[#B9D3D6]">
                    全臺同期均：
                    <strong className="font-mono text-[#332419] castle:text-[#F0E8D8] xianxia:text-[#EFF6F6]">
                      {activeCrossRef.nationalMonthPm25.toFixed(1)}
                    </strong>
                  </div>
                </div>

                {/* 2. Island-wide Relative Position */}
                <div className="min-w-0 overflow-hidden rounded-lg border border-[#DFD1B8] bg-[#FFFBF2] p-2.5 castle:border-[#4A3C63] castle:bg-[#1F1830] xianxia:border-[#2E5466] xianxia:bg-[#152936]">
                  <div className="truncate text-[0.8125rem] text-[#6D5C4B] castle:text-[#B5A8C7] xianxia:text-[#B9D3D6]">
                    同期全臺相對位置
                  </div>
                  <div className="mt-1 flex flex-wrap items-baseline gap-x-1 gap-y-0.5 font-mono tabular-nums">
                    <span className="text-base font-bold text-[#332419] whitespace-nowrap castle:text-[#F5EFE2] xianxia:text-[#EFF6F6]">
                      第 {activeCrossRef.islandRank} 高
                    </span>
                    <span className="text-[0.8125rem] text-[#7A6855] whitespace-nowrap castle:text-[#A89BB8] xianxia:text-[#9EC2C7]">
                      / {activeCrossRef.totalCounties} 縣市
                    </span>
                  </div>
                  <div className="mt-1 text-[0.8125rem] leading-snug text-[#6D5C4B] castle:text-[#B5A8C7] xianxia:text-[#B9D3D6]">
                    {activeCrossRef.vsNationalPct >= 0
                      ? `高於均值 +${activeCrossRef.vsNationalPct}%`
                      : `低於均值 ${activeCrossRef.vsNationalPct}%`}
                  </div>
                </div>

                {/* 3. YoY Change vs Same Month Prior Year */}
                <div className="min-w-0 overflow-hidden rounded-lg border border-[#DFD1B8] bg-[#FFFBF2] p-2.5 castle:border-[#4A3C63] castle:bg-[#1F1830] xianxia:border-[#2E5466] xianxia:bg-[#152936]">
                  <div className="truncate text-[0.8125rem] text-[#6D5C4B] castle:text-[#B5A8C7] xianxia:text-[#B9D3D6]">
                    較前一年同期變化
                  </div>
                  {activeCrossRef.yoyDeltaPm25 !== null && activeCrossRef.yoyPct !== null ? (
                    <>
                      <div
                        className={`mt-1 inline-flex items-center gap-0.5 font-mono text-base font-bold tabular-nums whitespace-nowrap ${
                          activeCrossRef.yoyDirection === 'improved'
                            ? 'text-[#2B6649] castle:text-[#5FD9A6] xianxia:text-[#7CE0C3]'
                            : activeCrossRef.yoyDirection === 'worsened'
                              ? 'text-[#A83828] castle:text-[#FF8A96] xianxia:text-[#FFAE99]'
                              : 'text-[#5C4B3B] castle:text-[#D5C9E2] xianxia:text-[#CBE0E3]'
                        }`}
                      >
                        {activeCrossRef.yoyDirection === 'improved' ? (
                          <ArrowDownRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                        ) : activeCrossRef.yoyDirection === 'worsened' ? (
                          <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                        ) : null}
                        <span>
                          {activeCrossRef.yoyDeltaPm25 > 0 ? '+' : ''}
                          {activeCrossRef.yoyDeltaPm25.toFixed(1)}
                        </span>
                      </div>
                      <div className="mt-1 text-[0.8125rem] leading-snug text-[#6D5C4B] castle:text-[#B5A8C7] xianxia:text-[#B9D3D6]">
                        {activeCrossRef.yoyDirection === 'improved'
                          ? `較前一年改善 ${Math.abs(activeCrossRef.yoyPct)}%`
                          : activeCrossRef.yoyDirection === 'worsened'
                            ? `較前一年升高 +${Math.abs(activeCrossRef.yoyPct)}%`
                            : '與前一年同月持平'}
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="mt-1 font-mono text-base font-bold text-[#7A6855] whitespace-nowrap castle:text-[#A89BB8] xianxia:text-[#9EC2C7]">
                        無法比較
                      </div>
                      <div className="mt-1 text-[0.8125rem] leading-snug text-[#7A6855] castle:text-[#A89BB8] xianxia:text-[#9EC2C7]">
                        前一年同月沒有資料
                      </div>
                    </>
                  )}
                </div>
              </div>

              <p className="mt-3 text-[0.8125rem] leading-relaxed text-[#6D5C4B] castle:text-[#B5A8C7] xianxia:text-[#B9D3D6]">
                對照說明：事件發生月份（{activeCrossRef.monthKey}）平均每站不良天數為{' '}
                <strong className="font-mono text-[#332419] castle:text-[#F5EFE2] xianxia:text-[#EFF6F6]">
                  {activeCrossRef.monthOver100Days.toFixed(1)} 天
                </strong>
                ；本交叉對照協助讀者獨立檢驗倡議時機與客觀空品狀態之關聯。
              </p>
                </>
              ) : (
                <p className="mt-3 text-left text-[0.9375rem] leading-relaxed text-[#5C4B3B] castle:text-[#CEC3DE] xianxia:text-[#CBE0E3]">
                  <strong>這個月還沒有空品統計。</strong>環境部公布整年資料後才會顯示對照。
                </p>
              )}
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-start justify-between gap-3 py-2 sm:flex-row sm:items-center">
            <div>
              <h3 className="font-serif text-base font-bold text-[#332419] castle:text-[#F2D591] xianxia:text-[#F2C96B]">
                {hasActiveFilter
                  ? `${selectedCounty}在目前篩選條件下尚無符合的環團發聲紀錄`
                  : `${selectedCounty}目前尚未收錄公開環團空污事件`}
              </h3>
              <p className="mt-1 text-[0.8125rem] text-[#6D5C4B] castle:text-[#BEB2D1] xianxia:text-[#B9D3D6]">
                {hasActiveFilter
                  ? '您可重設篩選條件，或切換至高雄市、臺中市、臺北市、彰化縣、雲林縣、屏東縣檢視完整編年史。'
                  : '歡迎透過右上角 GitHub 投稿按鈕，檢附可公開查證之新聞連結協助社群補登在地事件，或先瀏覽已建檔代表縣市。'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {hasActiveFilter ? (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#352418] px-3 py-1.5 text-[0.8125rem] font-semibold text-[#FCEAC6] castle:bg-[#3A2857] castle:text-[#F6E2B3] xianxia:bg-[#1E4457] xianxia:text-[#F2C96B]"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>重設篩選</span>
                </button>
              ) : (
                <a
                  href={githubIssueUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#B68438] bg-[#FBF0D6] px-3 py-1.5 text-[0.8125rem] font-semibold text-[#4A2E0D] castle:border-[#C9A66B] castle:bg-[#2C2042] castle:text-[#F4D99B] xianxia:border-[#D8B872]/80 xianxia:bg-[#1E4457] xianxia:text-[#F2C96B]"
                >
                  <FilePenLine className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>協助補登 {selectedCounty} 事件</span>
                </a>
              )}
            </div>
          </div>
        )}
      </section>

      {/* =====================================================================
          CARD 4: Cross-Term "Actual Pollution vs. Advocacy Density" Objective Table
      ===================================================================== */}
      <section
        className="desk-cardstock max-w-full overflow-hidden rounded-xl p-4 sm:p-5"
        data-testid="cross-term-density-table"
      >
        <div className="mb-3 flex flex-wrap items-start justify-between gap-2 border-b border-[#DFD1B8] pb-2.5 castle:border-[#3D3155] xianxia:border-[#224254]">
          <div>
            <div className="flex items-center gap-1.5">
              <BarChart3
                className="h-4 w-4 text-[#9A3412] castle:text-[#E5C17A] xianxia:text-[#F2C96B]"
                aria-hidden="true"
              />
              <h3 className="font-serif text-base font-bold text-[#332419] castle:text-[#F5EFE2] xianxia:text-[#EFF6F6]">
                {selectedCounty} · 跨任期「實際空污 vs. 環團發聲密度」客觀對照表
              </h3>
            </div>
            <p className="mt-0.5 text-[0.8125rem] text-[#6D5C4B] castle:text-[#BEB2D1] xianxia:text-[#B9D3D6]">
              並列各屆法定任期的四項統計，新任期待資料累積後才計算；發聲次數與密度指標會隨上方環團、訴求對象及選前 90 天篩選條件即時重算。
            </p>
          </div>
          {hasActiveFilter ? (
            <span className="rounded-md border border-[#B68438]/60 bg-[#FBF1DB] px-2 py-0.5 text-[0.8125rem] font-semibold text-[#6D470F] castle:border-[#C9A66B]/60 castle:bg-[#2B2040] castle:text-[#F2D591] xianxia:border-[#D8B872]/65 xianxia:bg-[#1E4457] xianxia:text-[#F2C96B]">
              已套用篩選條件
            </span>
          ) : null}
        </div>

        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-[0.8125rem]">
            <thead>
              <tr className="border-b border-[#DFD1B8] text-[0.8125rem] text-[#6D5C4B] castle:border-[#3D3155] castle:text-[#B5A8C7] xianxia:border-[#224254] xianxia:text-[#B9D3D6]">
                <th className="py-2 pr-3 font-semibold">法定任期區間</th>
                <th className="px-3 py-2 text-right font-semibold">
                  ① 任期平均 PM2.5（對照全國）
                </th>
                <th className="px-3 py-2 text-right font-semibold">
                  ② 不良空品天數 (AQI &gt; 100)
                </th>
                <th className="px-3 py-2 text-right font-semibold">
                  ③ 符合篩選之發聲次數
                </th>
                <th className="pl-3 py-2 text-right font-semibold">
                  ④ 聲量密度（每 100 天不良空品）
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECE2CE] castle:divide-[#2D2342] xianxia:divide-[#224254]">
              {densityRows.map((row) => {
                const barWidthPct =
                  row.densityPer100BadDays !== null
                    ? Math.min(100, Math.round((row.densityPer100BadDays / maxDensity) * 100))
                    : 0;
                return (
                  <tr
                    key={row.termId}
                    data-testid={`density-row-${row.termId}`}
                    className="hover:bg-[#F7F1E5] transition-colors castle:hover:bg-[#211A33] xianxia:hover:bg-[#173242]"
                  >
                    <td className="py-2.5 pr-3 whitespace-nowrap">
                      <div className="font-serif font-bold text-[#332419] castle:text-[#F5EFE2] xianxia:text-[#EFF6F6]">
                        {row.termLabel}
                      </div>
                      <div className="font-mono text-[0.8125rem] text-[#7A6855] castle:text-[#9A8DB0] xianxia:text-[#9EC2C7]">
                        {row.period}
                      </div>
                      {row.dataEnd ? (
                        <div className="text-[0.8125rem] text-[#7A6855] castle:text-[#B5A8C7] xianxia:text-[#B9D3D6]">
                          空品與密度算到 {row.dataEnd}
                        </div>
                      ) : null}
                    </td>

                    <td className="px-3 py-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                      <div className="font-bold text-[#332419] castle:text-[#F5EFE2] xianxia:text-[#EFF6F6]">
                        {row.pm25Avg.toFixed(1)}{' '}
                        <span className="text-[0.8125rem] font-normal text-[#7A6855] castle:text-[#A89BB8] xianxia:text-[#9EC2C7]">
                          µg/m³
                        </span>
                      </div>
                      <div className="text-[0.8125rem] text-[#6D5C4B] castle:text-[#B5A8C7] xianxia:text-[#B9D3D6]">
                        全國 {row.nationalPm25Avg.toFixed(1)}（
                        {row.pm25VsNationalDelta > 0
                          ? `+${row.pm25VsNationalDelta.toFixed(1)}`
                          : row.pm25VsNationalDelta.toFixed(1)}
                        ）
                      </div>
                    </td>

                    <td className="px-3 py-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                      <span className="text-sm font-bold text-[#B55427] castle:text-[#F4B266] xianxia:text-[#F2C96B]">
                        {row.aqiOver100Days}
                      </span>{' '}
                      <span className="text-[0.8125rem] text-[#7A6855] castle:text-[#A89BB8] xianxia:text-[#9EC2C7]">天</span>
                    </td>

                    <td className="px-3 py-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                      <span className="text-sm font-bold text-[#332419] castle:text-[#F2D591] xianxia:text-[#F2C96B]">
                        {row.eventCount}
                      </span>{' '}
                      <span className="text-[0.8125rem] text-[#7A6855] castle:text-[#A89BB8] xianxia:text-[#9EC2C7]">次</span>
                    </td>

                    <td className="pl-3 py-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                      <div className="inline-flex flex-col items-end gap-1">
                        <span className="font-bold text-[#2B6649] castle:text-[#5FD9A6] xianxia:text-[#7CE0C3]">
                          {row.densityPer100BadDays !== null
                            ? `${row.densityPer100BadDays.toFixed(2)} 次 / 百天`
                            : '無不良日基準'}
                        </span>
                        <div className="h-1.5 w-28 overflow-hidden rounded-full bg-[#E5D9C3] castle:bg-[#2B2240] wuxia:bg-[#E9E1D2] xianxia:bg-[#1B3A4B]">
                          <div
                            className="h-full rounded-full bg-[#9A3412] transition-all castle:bg-[#D8B878] wuxia:bg-[#B83B2E] xianxia:bg-[#F2C96B]"
                            style={{ width: `${barWidthPct}%` }}
                          />
                        </div>
                      </div>
                    </td>
                  </tr>
                );
              })}
              <tr
                data-testid={`density-row-${ACCUMULATING_TERM.termId}`}
                className="bg-[#FBF4E4] text-[#5C4B3B] castle:bg-[#1B1530] castle:text-[#CEC3DE] xianxia:bg-[#122A38] xianxia:text-[#CBE0E3]"
              >
                <td className="py-2.5 pr-3 whitespace-nowrap">
                  <div className="font-serif font-bold text-[#332419] castle:text-[#F5EFE2] xianxia:text-[#EFF6F6]">
                    {ACCUMULATING_TERM.label}
                  </div>
                  <div className="font-mono text-[0.8125rem]">2026-12 起</div>
                </td>
                <td className="px-3 py-2.5 text-right text-[0.8125rem]">資料累積中</td>
                <td className="px-3 py-2.5 text-right text-[0.8125rem]">資料累積中</td>
                <td className="px-3 py-2.5 text-right text-[0.8125rem]">
                  {accumulatingEventCount > 0 ? `${accumulatingEventCount} 次` : '尚無紀錄'}
                </td>
                <td className="py-2.5 pl-3 text-right text-[0.8125rem]">暫不計算</td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Neutrality & Open-Source Attribution Disclaimer Footer */}
        <div
          className="mt-3.5 border-t border-[#E6DAC4] pt-2.5 text-left text-[0.8125rem] leading-relaxed text-[#7A6855] castle:border-[#3D3155] castle:text-[#A699BC] xianxia:border-[#224254] xianxia:text-[#B9D3D6]"
          data-testid="chronicle-neutrality-disclaimer"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>中立聲明：僅彙整公開新聞與官方空品數據，不代表任何政黨或團體立場。</span>
            <span className="font-mono text-[0.8125rem] whitespace-nowrap">
              Schema v{ADVOCACY_EVENTS_DATA.schemaVersion} · {ADVOCACY_EVENTS_DATA.lastReviewed}
            </span>
          </div>
          <ExpandableNote
            className="mt-1.5"
            expandLabel="展開完整免責與查核說明"
            collapseLabel="收合免責與查核說明"
          >
            {ADVOCACY_EVENTS_DATA.dataNotice}
          </ExpandableNote>
        </div>
      </section>
    </div>
  );
}
