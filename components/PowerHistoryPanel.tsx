'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowUpRight,
  Calendar,
  Plus,
  RotateCcw,
  Search,
  Table2,
  X,
} from 'lucide-react';
import ExpandableNote from '@/components/ExpandableNote';
import {
  clearPowerHistoryCache,
  fetchPowerDailyValidatedResult,
  fetchPowerHistoryIndexWithStatus,
  fetchPowerMonthlyAggregateResult,
} from '@/lib/dataset';
import { buildAirCountyTrendHref } from '@/lib/shareCodec';
import type { PowerDailyFile } from '@/lib/power';
import {
  POWER_HISTORY_ALL_KEY,
  POWER_HISTORY_PLANTS,
  type PowerHistoryIndexFile,
  type PowerMonthlyDailyAggregateFile,
} from '@/lib/power-history';
import {
  buildPowerHistoryDataset,
  computeNiceYAxisMax,
  computePowerHistoryView,
  getPowerHistoryPlantMeta,
  listDatesInRange,
  listMonthsInRange,
  MAX_HISTORY_SELECTED_PLANTS,
  MAX_HOURLY_SPAN_DAYS,
  normalizeHistoryPlantSelection,
  POWER_HISTORY_FUEL_STYLE,
  POWER_HISTORY_PLANT_PALETTE,
  resolveHistoryDateRange,
  splitContiguousRuns,
  type HistoryChartPoint,
  type PowerHistoryDisplayMode,
  type PowerHistoryRangePreset,
  type PowerHistoryResolution,
} from '@/lib/power-history-view';
import type { WorldThemeId } from '@/lib/types';

export interface PowerHistoryPanelState {
  plants: string[];
  range: PowerHistoryRangePreset;
  startDate?: string;
  endDate?: string;
  displayMode: PowerHistoryDisplayMode;
  resolution: PowerHistoryResolution;
}

export interface PowerHistoryFreshnessInfo {
  dataMode: 'seed' | 'live';
  fetchedAt?: string | null;
  sourceUpdatedAt?: string | null;
  lastUpdated: string;
  isFallback: boolean;
}

interface PowerHistoryPanelProps {
  worldTheme: WorldThemeId;
  initialState: PowerHistoryPanelState;
  onChangeState: (next: PowerHistoryPanelState) => void;
  onReportFreshness?: (info: PowerHistoryFreshnessInfo | null) => void;
}

const RANGE_PRESETS: ReadonlyArray<{ id: PowerHistoryRangePreset; label: string }> = [
  { id: '24h', label: '24 小時' },
  { id: '7d', label: '7 天' },
  { id: '30d', label: '30 天' },
  { id: '90d', label: '90 天' },
  { id: '1y', label: '1 年' },
  { id: 'all', label: '全部' },
];

const DISPLAY_MODES: ReadonlyArray<{ id: PowerHistoryDisplayMode; label: string }> = [
  { id: 'stack_fuel', label: '依燃料堆疊' },
  { id: 'share_pct', label: '燃料占比（%）' },
  { id: 'stack_plant', label: '依電廠堆疊' },
];

const RESOLUTION_OPTIONS: ReadonlyArray<{ id: PowerHistoryResolution; label: string }> = [
  { id: 'auto', label: '自動' },
  { id: 'hourly', label: '逐時' },
  { id: 'daily', label: '逐日' },
  { id: 'monthly', label: '逐月' },
];

const PLANT_GROUPS: ReadonlyArray<{ title: string; ids: readonly string[] }> = [
  {
    title: '主要火力（10 座）',
    ids: [
      'coal-taichung',
      'coal-linkou',
      'coal-mailiao',
      'gas-datan',
      'gas-tongxiao',
      'gas-hsinta',
      'thermal-dalin',
      'thermal-hsiehho',
      'gas-nanpu',
      'coal-hoping',
    ],
  },
  {
    title: '水力與抽蓄（3 座）',
    ids: ['hydro-mingtan', 'hydro-daguan', 'hydro-deji'],
  },
  {
    title: '核能（3 座，已除役仍留存零出力紀錄）',
    ids: ['nuclear-npp1', 'nuclear-npp2', 'nuclear-npp3'],
  },
];

async function runWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const idx = cursor;
      cursor += 1;
      results[idx] = await worker(items[idx]);
    }
  });
  await Promise.all(workers);
  return results;
}

function formatNumber(val: number, digits = 0): string {
  return val.toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export default function PowerHistoryPanel({
  worldTheme,
  initialState,
  onChangeState,
  onReportFreshness,
}: PowerHistoryPanelProps) {
  const isCastle = worldTheme === 'castlevania';
  const isStorybook = worldTheme === 'storybook';
  const isWuxia = worldTheme === 'wuxia';
  const isXianxia = worldTheme === 'xianxia';

  const [selectedPlants, setSelectedPlants] = useState<string[]>(() =>
    normalizeHistoryPlantSelection(initialState.plants)
  );
  const [rangePreset, setRangePreset] = useState<PowerHistoryRangePreset>(initialState.range);
  const [customStart, setCustomStart] = useState<string>(initialState.startDate ?? '');
  const [customEnd, setCustomEnd] = useState<string>(initialState.endDate ?? '');
  const [displayMode, setDisplayMode] = useState<PowerHistoryDisplayMode>(initialState.displayMode);
  const [resolution, setResolution] = useState<PowerHistoryResolution>(initialState.resolution);

  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerQuery, setPickerQuery] = useState('');
  const [showCapacityLine, setShowCapacityLine] = useState(true);
  const [showDataTable, setShowDataTable] = useState(false);

  // 索引與資料載入狀態（打包為單一 loadedPayload，嚴格防止新索引配舊資料之混源畫面）
  const [indexFile, setIndexFile] = useState<PowerHistoryIndexFile | null>(null);
  const [indexFallback, setIndexFallback] = useState(false);
  const [indexStatus, setIndexStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [loadedPayload, setLoadedPayload] = useState<{
    key: string;
    index: PowerHistoryIndexFile;
    monthlyFiles: Map<string, PowerMonthlyDailyAggregateFile>;
    dailyFiles: Map<string, PowerDailyFile>;
  } | null>(null);
  const [loadErrorCount, setLoadErrorCount] = useState(0);
  const [reloadNonce, setReloadNonce] = useState(0);

  // 互動焦點與底部 Brush
  const [brushRange, setBrushRange] = useState<{ startIdx: number; endIdx: number } | null>(null);
  const [activePointIdx, setActivePointIdx] = useState<number | null>(null);
  const [chartWidth, setChartWidth] = useState<number>(860);
  // 採 callback ref 狀態，確保圖表由 loading 狀態掛載後立即啟動 ResizeObserver（修 M1）
  const [chartContainerEl, setChartContainerEl] = useState<HTMLDivElement | null>(null);

  const requestSeqRef = useRef(0);
  const brushTrackRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    mode: 'start' | 'end' | 'move';
    originX: number;
    origStart: number;
    origEnd: number;
    rafId: number | null;
    pendingRange: { startIdx: number; endIdx: number } | null;
  } | null>(null);

  // 監測容器寬度（ResizeObserver），確保 SVG 文字維持 >= 13px 真實顯示尺寸
  useEffect(() => {
    if (!chartContainerEl || typeof ResizeObserver === 'undefined') return;
    const updateWidth = () => {
      const next = Math.max(320, Math.floor(chartContainerEl.clientWidth));
      setChartWidth((prev) => (Math.abs(prev - next) >= 4 ? next : prev));
    };
    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(chartContainerEl);
    return () => observer.disconnect();
  }, [chartContainerEl]);

  // 卸載時清理尚未執行的 Brush 動畫影格（修 L1）
  useEffect(() => {
    return () => {
      const rafId = dragStateRef.current?.rafId;
      if (rafId !== null && rafId !== undefined) {
        window.cancelAnimationFrame(rafId);
      }
      dragStateRef.current = null;
    };
  }, []);

  // 首次載入歷史索引（進入第 4 子分頁才啟動抓取）
  useEffect(() => {
    let cancelled = false;
    fetchPowerHistoryIndexWithStatus()
      .then((res) => {
        if (cancelled) return;
        setIndexFile(res.data);
        setIndexFallback(res.isFallback);
        setIndexStatus('ready');
        onReportFreshness?.({
          dataMode: res.data.dataMode,
          fetchedAt: res.data.fetchedAt,
          sourceUpdatedAt: res.data.sourceUpdatedAt,
          lastUpdated: res.data.lastUpdated,
          isFallback: res.isFallback,
        });
      })
      .catch(() => {
        if (!cancelled) setIndexStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, [reloadNonce, onReportFreshness]);

  // 同步外部狀態（供分享碼與 sessionStorage 使用）
  useEffect(() => {
    onChangeState({
      plants: selectedPlants,
      range: rangePreset,
      startDate: rangePreset === 'custom' ? customStart : undefined,
      endDate: rangePreset === 'custom' ? customEnd : undefined,
      displayMode,
      resolution,
    });
  }, [selectedPlants, rangePreset, customStart, customEnd, displayMode, resolution, onChangeState]);

  const resolvedRange = useMemo(() => {
    if (!indexFile) return null;
    return resolveHistoryDateRange({
      preset: rangePreset,
      customStart: customStart || null,
      customEnd: customEnd || null,
      firstDate: indexFile.firstDate,
      lastDate: indexFile.lastDate,
    });
  }, [indexFile, rangePreset, customStart, customEnd]);

  const currentFetchKey = useMemo(() => {
    if (indexStatus !== 'ready' || !indexFile || !resolvedRange) return '';
    return `${indexFile.lastUpdated}::${indexFile.dataMode}::${indexFallback ? 1 : 0}::${resolvedRange.startDate}::${resolvedRange.endDate}::${rangePreset}::${resolution}::${reloadNonce}`;
  }, [indexStatus, indexFile, indexFallback, resolvedRange, rangePreset, resolution, reloadNonce]);

  const isPayloadReady = Boolean(
    currentFetchKey && loadedPayload && loadedPayload.key === currentFetchKey
  );
  const dataLoading = Boolean(currentFetchKey && !isPayloadReady);

  // 當區間或索引變動時抓取必要之月彙整與（若需）逐時日檔
  useEffect(() => {
    if (indexStatus !== 'ready' || !indexFile || !resolvedRange || !currentFetchKey) return;
    const seq = requestSeqRef.current + 1;
    requestSeqRef.current = seq;
    const targetKey = currentFetchKey;
    const targetIndex = indexFile;

    const expectedMode = targetIndex.dataMode;
    const useSeedOnly = indexFallback || expectedMode === 'seed';
    const indexRevision = `${targetIndex.lastUpdated}::${targetIndex.lastDate ?? ''}`;
    const latestMonth = targetIndex.lastDate ? targetIndex.lastDate.slice(0, 7) : '';

    const neededMonths = listMonthsInRange(resolvedRange.startDate, resolvedRange.endDate).filter((m) =>
      targetIndex.months.includes(m)
    );
    const shouldFetchHourly =
      rangePreset === '24h' ||
      (resolution === 'hourly' && resolvedRange.spanDays <= MAX_HOURLY_SPAN_DAYS) ||
      (resolution === 'auto' && resolvedRange.spanDays <= 7);

    const neededDates = shouldFetchHourly
      ? listDatesInRange(resolvedRange.startDate, resolvedRange.endDate)
      : [];

    const loadAll = async () => {
      let errors = 0;
      const nextMonthly = new Map<string, PowerMonthlyDailyAggregateFile>();
      const nextDaily = new Map<string, PowerDailyFile>();

      await runWithConcurrency(neededMonths, 4, async (m) => {
        const res = await fetchPowerMonthlyAggregateResult(m, {
          expectedDataMode: expectedMode,
          indexRevision,
          isCurrentMonth: m === latestMonth,
          useSeedOnly,
        });
        if (res.status === 'ok') {
          nextMonthly.set(m, res.data);
        } else if (res.status === 'error') {
          errors += 1;
        }
      });

      if (neededDates.length > 0) {
        await runWithConcurrency(neededDates, 4, async (d) => {
          const res = await fetchPowerDailyValidatedResult(d, {
            expectedDataMode: expectedMode,
            indexRevision,
            isLatestDate: d === targetIndex.lastDate,
            useSeedOnly,
          });
          if (res.status === 'ok') {
            nextDaily.set(d, res.data);
          } else if (res.status === 'error') {
            errors += 1;
          }
        });
      }

      if (requestSeqRef.current !== seq) return;
      setLoadedPayload({
        key: targetKey,
        index: targetIndex,
        monthlyFiles: nextMonthly,
        dailyFiles: nextDaily,
      });
      setLoadErrorCount(errors);
    };

    loadAll().catch(() => {
      if (requestSeqRef.current !== seq) return;
      setLoadedPayload({
        key: targetKey,
        index: targetIndex,
        monthlyFiles: new Map(),
        dailyFiles: new Map(),
      });
      setLoadErrorCount((prev) => prev + 1);
    });
  }, [indexStatus, indexFile, indexFallback, resolvedRange, rangePreset, resolution, currentFetchKey]);

  const dataset = useMemo(() => {
    if (!isPayloadReady || !loadedPayload || !resolvedRange) return null;
    return buildPowerHistoryDataset({
      selectedPlants,
      startDate: resolvedRange.startDate,
      endDate: resolvedRange.endDate,
      preset: rangePreset,
      displayMode,
      requestedResolution: resolution,
      monthlyFiles: loadedPayload.monthlyFiles,
      dailyFiles: loadedPayload.dailyFiles,
      indexLastDate: loadedPayload.index.lastDate,
      indexLastUpdatedAt: loadedPayload.index.lastUpdated ?? loadedPayload.index.sourceUpdatedAt,
      dataMode: loadedPayload.index.dataMode,
    });
  }, [isPayloadReady, loadedPayload, resolvedRange, selectedPlants, rangePreset, displayMode, resolution]);

  // 依據 Brush 切片後之主圖與 6 項 KPI（未綁定 loadedPayload 之前回傳 null，杜絕新索引配舊資料）
  const activeView = useMemo(() => {
    if (!dataset) return null;
    return computePowerHistoryView(dataset, brushRange);
  }, [dataset, brushRange]);

  const selectedPlantMetas = useMemo(
    () => selectedPlants.map((id) => getPowerHistoryPlantMeta(id)),
    [selectedPlants]
  );

  const singlePlantAirLink = useMemo(() => {
    if (selectedPlants.length !== 1 || selectedPlants[0] === POWER_HISTORY_ALL_KEY) return null;
    const meta = POWER_HISTORY_PLANTS.find((p) => p.id === selectedPlants[0]);
    if (!meta?.airLinkCounty) return null;
    return {
      county: meta.airLinkCounty,
      href: buildAirCountyTrendHref(meta.airLinkCounty),
    };
  }, [selectedPlants]);

  const firstMeasuredNotice = useMemo(() => {
    if (!indexFile || !activeView) return null;
    const notes: string[] = [];
    for (const id of selectedPlants) {
      if (id === POWER_HISTORY_ALL_KEY) continue;
      const entry = indexFile.plants.find((p) => p.id === id);
      if (entry?.firstMeasuredDate && activeView.activeStartDate < entry.firstMeasuredDate) {
        notes.push(`${entry.shortName}（${entry.firstMeasuredDate} 起）`);
      }
    }
    if (notes.length === 0) return null;
    return `所選區間早於部分電廠開始留存單廠分燃料實測之日期：${notes.join('、')}。`;
  }, [indexFile, activeView, selectedPlants]);

  // 切換電廠控制
  const handleSelectAllTaiwan = () => {
    setSelectedPlants([POWER_HISTORY_ALL_KEY]);
    if (displayMode === 'stack_plant') setDisplayMode('stack_fuel');
    setBrushRange(null);
    setActivePointIdx(null);
  };

  const handleTogglePlant = (plantId: string) => {
    setSelectedPlants((prev) => {
      if (prev.includes(plantId)) {
        const next = prev.filter((id) => id !== plantId);
        if (next.length === 0) return [POWER_HISTORY_ALL_KEY];
        if (next.length === 1 && displayMode === 'stack_plant') setDisplayMode('stack_fuel');
        return next;
      }
      const base = prev.filter((id) => id !== POWER_HISTORY_ALL_KEY);
      if (base.length >= MAX_HISTORY_SELECTED_PLANTS) return prev;
      return [...base, plantId];
    });
    setBrushRange(null);
    setActivePointIdx(null);
  };

  const handleRemovePlantChip = (plantId: string) => {
    setSelectedPlants((prev) => {
      const next = prev.filter((id) => id !== plantId);
      if (next.length === 0) return [POWER_HISTORY_ALL_KEY];
      if (next.length === 1 && displayMode === 'stack_plant') setDisplayMode('stack_fuel');
      return next;
    });
    setBrushRange(null);
    setActivePointIdx(null);
  };

  const handlePresetClick = (preset: PowerHistoryRangePreset) => {
    setRangePreset(preset);
    setBrushRange(null);
    setActivePointIdx(null);
  };

  const handleCustomDateChange = (kind: 'start' | 'end', value: string) => {
    if (!value || !resolvedRange) return;
    if (kind === 'start') {
      setCustomStart(value);
      setCustomEnd(rangePreset === 'custom' && customEnd ? customEnd : resolvedRange.endDate);
    } else {
      setCustomStart(rangePreset === 'custom' && customStart ? customStart : resolvedRange.startDate);
      setCustomEnd(value);
    }
    setRangePreset('custom');
    setBrushRange(null);
    setActivePointIdx(null);
  };

  const handleRetryLoad = () => {
    clearPowerHistoryCache();
    requestSeqRef.current += 1;
    setIndexFile(null);
    setLoadedPayload(null);
    setIndexStatus('loading');
    setLoadErrorCount(0);
    setBrushRange(null);
    setActivePointIdx(null);
    onReportFreshness?.(null);
    setReloadNonce((n) => n + 1);
  };

  // 系列顏色與名稱查詢
  const getSeriesMeta = useCallback(
    (key: string, idx: number) => {
      if (displayMode === 'stack_plant') {
        const meta = getPowerHistoryPlantMeta(key);
        const palette = POWER_HISTORY_PLANT_PALETTE[worldTheme];
        return {
          label: meta.shortName,
          color: palette[idx % palette.length] ?? '#2B6E9E',
        };
      }
      const fuelMeta = POWER_HISTORY_FUEL_STYLE[key as keyof typeof POWER_HISTORY_FUEL_STYLE];
      return {
        label: fuelMeta?.label ?? key,
        color: fuelMeta?.colors[worldTheme] ?? '#5F666D',
      };
    },
    [displayMode, worldTheme]
  );

  // Brush 拖曳邏輯（Pointer Capture + requestAnimationFrame 節流）
  const atomCount = dataset?.atoms.length ?? 0;
  const brushStartIdx = activeView?.brushStartIdx ?? 0;
  const brushEndIdx = activeView?.brushEndIdx ?? Math.max(0, atomCount - 1);
  const isBrushed = atomCount > 1 && (brushStartIdx > 0 || brushEndIdx < atomCount - 1);

  const startBrushDrag = (
    e: React.PointerEvent<HTMLElement>,
    mode: 'start' | 'end' | 'move'
  ) => {
    if (atomCount <= 1) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      mode,
      originX: e.clientX,
      origStart: brushStartIdx,
      origEnd: brushEndIdx,
      rafId: null,
      pendingRange: null,
    };
  };

  const moveBrushDrag = (e: React.PointerEvent<HTMLElement>) => {
    const drag = dragStateRef.current;
    const track = brushTrackRef.current;
    if (!drag || !track || atomCount <= 1) return;
    const rect = track.getBoundingClientRect();
    if (rect.width <= 0) return;

    const deltaPx = e.clientX - drag.originX;
    const deltaIdx = Math.round((deltaPx / rect.width) * (atomCount - 1));
    const maxIdx = atomCount - 1;

    let nextRange: { startIdx: number; endIdx: number };
    if (drag.mode === 'start') {
      const nextStart = Math.max(0, Math.min(drag.origEnd, drag.origStart + deltaIdx));
      nextRange = { startIdx: nextStart, endIdx: drag.origEnd };
    } else if (drag.mode === 'end') {
      const nextEnd = Math.min(maxIdx, Math.max(drag.origStart, drag.origEnd + deltaIdx));
      nextRange = { startIdx: drag.origStart, endIdx: nextEnd };
    } else {
      const width = drag.origEnd - drag.origStart;
      const nextStart = Math.max(0, Math.min(maxIdx - width, drag.origStart + deltaIdx));
      nextRange = { startIdx: nextStart, endIdx: nextStart + width };
    }

    drag.pendingRange = nextRange;
    if (drag.rafId !== null) window.cancelAnimationFrame(drag.rafId);
    drag.rafId = window.requestAnimationFrame(() => {
      if (drag.pendingRange) {
        setBrushRange(drag.pendingRange);
        drag.pendingRange = null;
      }
      drag.rafId = null;
      setActivePointIdx(null);
    });
  };

  const endBrushDrag = () => {
    const drag = dragStateRef.current;
    if (drag?.rafId !== null && drag?.rafId !== undefined) {
      window.cancelAnimationFrame(drag.rafId);
    }
    if (drag?.pendingRange) {
      setBrushRange(drag.pendingRange);
      setActivePointIdx(null);
    }
    dragStateRef.current = null;
  };

  // === SVG 幾何計算（動態依容器實寬，文字固定 >= 13px） ===
  const svgH = 290;
  const padL = 62;
  const padR = 18;
  const padT = 22;
  const padB = 40;
  const plotW = Math.max(180, chartWidth - padL - padR);
  const plotH = svgH - padT - padB;

  const chartPoints = useMemo(() => activeView?.points ?? [], [activeView]);
  const seriesKeys = useMemo(() => activeView?.seriesKeys ?? [], [activeView]);
  const isShareMode = displayMode === 'share_pct';

  const { yMax, yTicks } = useMemo(() => {
    if (isShareMode) {
      return { yMax: 100, yTicks: [0, 25, 50, 75, 100] };
    }
    let peak = 0;
    for (const pt of chartPoints) {
      if (pt.totalMW > peak) peak = pt.totalMW;
      if (showCapacityLine && pt.capacityMW && pt.capacityMW > peak) peak = pt.capacityMW;
    }
    const nice = computeNiceYAxisMax(peak);
    return { yMax: nice.max, yTicks: nice.ticks };
  }, [chartPoints, isShareMode, showCapacityLine]);

  const xOf = useCallback(
    (idx: number) => {
      if (chartPoints.length <= 1) return padL + plotW / 2;
      return padL + (idx / (chartPoints.length - 1)) * plotW;
    },
    [chartPoints.length, padL, plotW]
  );
  const yOf = useCallback(
    (val: number) => padT + plotH - (Math.min(yMax, Math.max(0, val)) / yMax) * plotH,
    [padT, plotH, yMax]
  );

  // 計算完整有效區段（遇完全缺測或多廠部分缺測皆斷開，絕不連成假面積或將未觀測電廠補零，修 H2）
  const contiguousRuns = useMemo(
    () => splitContiguousRuns(chartPoints, (p) => p.hasCompleteData),
    [chartPoints]
  );

  // 計算裝置容量階梯式虛線路徑（未知容量處自動斷線）
  const capacityPaths = useMemo(() => {
    if (isShareMode || !showCapacityLine || chartPoints.length === 0) return [];
    const segments: string[] = [];
    let current = '';
    for (let i = 0; i < chartPoints.length; i++) {
      const cap = chartPoints[i].capacityMW;
      if (cap !== null && cap > 0) {
        const x = xOf(i);
        const y = yOf(cap);
        current = current ? `${current} L ${x.toFixed(1)} ${y.toFixed(1)}` : `M ${x.toFixed(1)} ${y.toFixed(1)}`;
      } else if (current) {
        segments.push(current);
        current = '';
      }
    }
    if (current) segments.push(current);
    return segments;
  }, [isShareMode, showCapacityLine, chartPoints, xOf, yOf]);

  // X 軸防重疊刻度抽樣
  const xTickIndices = useMemo(() => {
    const n = chartPoints.length;
    if (n === 0) return [];
    const maxLabels = Math.max(3, Math.floor(plotW / 86));
    if (n <= maxLabels) return chartPoints.map((_, i) => i);
    const step = Math.ceil((n - 1) / (maxLabels - 1));
    const indices: number[] = [];
    for (let i = 0; i < n; i += step) indices.push(i);
    if (indices[indices.length - 1] !== n - 1) indices.push(n - 1);
    return indices;
  }, [chartPoints, plotW]);

  const focusedPoint: HistoryChartPoint | null = useMemo(() => {
    if (chartPoints.length === 0) return null;
    if (activePointIdx !== null && chartPoints[activePointIdx]) return chartPoints[activePointIdx];
    return null;
  }, [chartPoints, activePointIdx]);

  // 底部 Brush 縮圖路徑（直接依 atoms 層級繪製，確保月模式下縮圖與滑桿索引 100% 對應，修 L2）
  const brushSvgPath = useMemo(() => {
    const atoms = dataset?.atoms ?? [];
    if (atoms.length === 0) return '';
    const totals = atoms.map((a) => {
      if (!a.allEntitiesPresent) return { hasData: false, totalMW: 0 };
      let sum = 0;
      for (const id of dataset?.selectedPlants ?? []) {
        const r = a.entityReadings[id];
        if (r && r.validHours > 0) sum += r.totalMWh / r.validHours;
      }
      return { hasData: true, totalMW: sum };
    });
    const peak = totals.reduce((m, p) => Math.max(m, p.totalMW), 1);
    const h = 40;
    const w = 1000;
    const runs = splitContiguousRuns(totals);
    return runs
      .filter((r) => r.length >= 2)
      .map((run) => {
        const top = run
          .map((e, i) => {
            const x = (e.index / Math.max(1, totals.length - 1)) * w;
            const y = h - 2 - (Math.min(peak, Math.max(0, e.item.totalMW)) / peak) * (h - 6);
            return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
          })
          .join(' ');
        const xEnd = (run[run.length - 1].index / Math.max(1, totals.length - 1)) * w;
        const xStart = (run[0].index / Math.max(1, totals.length - 1)) * w;
        return `${top} L ${xEnd.toFixed(1)} ${h} L ${xStart.toFixed(1)} ${h} Z`;
      })
      .join(' ');
  }, [dataset]);

  const brushLeftPct = atomCount > 1 ? (brushStartIdx / (atomCount - 1)) * 100 : 0;
  const brushRightPct = atomCount > 1 ? (brushEndIdx / (atomCount - 1)) * 100 : 100;

  // 主題常用色
  const gridStroke = isCastle ? '#342A4C' : isXianxia ? '#224254' : isStorybook ? '#DDD0BC' : isWuxia ? '#D7CEBD' : '#E0D1B8';
  const axisTextColor = isCastle ? '#B8AAD1' : isXianxia ? '#B9D3D6' : isStorybook ? '#5B483D' : isWuxia ? '#4A5357' : '#634E3A';
  const capLineColor = isCastle ? '#E2D9EE' : isXianxia ? '#EFF6F6' : isStorybook ? '#5B483D' : isWuxia ? '#1F2426' : '#4E3A28';

  const kpi = activeView?.kpi;

  const filteredGroups = useMemo(() => {
    const q = pickerQuery.trim();
    return PLANT_GROUPS.map((g) => {
      const items = g.ids
        .map((id) => POWER_HISTORY_PLANTS.find((p) => p.id === id))
        .filter((p): p is NonNullable<typeof p> => {
          if (!p) return false;
          if (!q) return true;
          return p.name.includes(q) || p.shortName.includes(q) || p.county.includes(q);
        });
      return { title: g.title, items };
    }).filter((g) => g.items.length > 0);
  }, [pickerQuery]);

  const handleChartKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (chartPoints.length === 0) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      setActivePointIdx((prev) => (prev === null ? 0 : Math.min(chartPoints.length - 1, prev + 1)));
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setActivePointIdx((prev) => (prev === null ? chartPoints.length - 1 : Math.max(0, prev - 1)));
    } else if (e.key === 'Escape') {
      setActivePointIdx(null);
    }
  };

  if (indexStatus === 'loading') {
    return (
      <section
        data-testid="power-history-panel"
        className="desk-cardstock rounded-2xl p-6 text-left"
      >
        <p className="text-base font-bold text-[#2B1F15] castle:text-[#F6E8CC] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]">
          正在載入電力歷史索引…
        </p>
        <p className="mt-1 text-[0.9375rem] text-[#6B543E] castle:text-[#B3A4CC] storybook:text-[#5B483D] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
          進入「歷史出力分析」分頁時才按需讀取索引與月彙整資料。
        </p>
      </section>
    );
  }

  if (indexStatus === 'error' || !indexFile || !resolvedRange) {
    return (
      <section
        data-testid="power-history-panel"
        className="desk-cardstock rounded-2xl p-6 text-left"
      >
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#B45309] castle:text-[#FBBF24]" aria-hidden="true" />
          <div>
            <h2 className="font-serif text-lg font-bold text-[#2B1F15] castle:text-[#F6E8CC] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]">
              目前無法取得電力歷史索引
            </h2>
            <p className="mt-1 text-[0.9375rem] text-[#5B4531] castle:text-[#CFC2E4] storybook:text-[#5B483D] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
              請確認網路連線後再重試。若遠端資料尚未啟用，本機仍會維持示範資料隔離。
            </p>
            <button
              type="button"
              onClick={handleRetryLoad}
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-[#B07A33] bg-[#2D1F14] px-3.5 py-2 text-[0.875rem] font-bold text-[#FCE6BA] hover:bg-[#3F2C1D] castle:border-[#C9A66B] castle:bg-[#342450] storybook:border-[#4E6B58] storybook:bg-[#4E6B58] storybook:text-[#FDF9F0] wuxia:border-[#1F2426] wuxia:bg-[#1F2426] wuxia:text-[#FAF6EE] xianxia:border-[#D8B872]/80 xianxia:bg-[#1E4457] xianxia:text-[#F2C96B]"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>重新載入</span>
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-4" data-testid="power-history-panel">
      {/* 控制區：電廠多選 + 時間區間 + 顯示與解析度 */}
      <section className="desk-cardstock rounded-2xl p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[0.8125rem] font-bold tracking-wider text-[#8C6842] castle:text-[#C9A66B] storybook:text-[#4E6B58] wuxia:text-[#4D7A6E] xianxia:text-[#F2C96B]">
              {indexFile.dataMode === 'seed' ? '示範觀測基準' : '歷史實測彙整'}・限全臺總計與 16 座台電直讀實測電廠
            </p>
            <h1 className="mt-0.5 font-serif text-xl font-bold text-[#2B1F15] castle:text-[#F6E8CC] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]">
              歷史出力分析與容量因數檢視
            </h1>
          </div>

          {singlePlantAirLink ? (
            <Link
              href={singlePlantAirLink.href}
              data-testid="history-air-link"
              className="wuxia-ink-active inline-flex items-center gap-1 rounded-lg border border-[#B07A33] bg-[#2D1F14] px-3 py-1.5 text-[0.875rem] font-bold text-[#FCE6BA] hover:bg-[#3F2C1D] castle:border-[#C9A66B] castle:bg-[#342450] castle:text-[#F8E2B0] storybook:border-[#4E6B58] storybook:bg-[#4E6B58] storybook:text-[#FDF9F0] wuxia:hover:bg-[#B83B2E] xianxia:border-[#D8B872]/80 xianxia:bg-[#1E4457] xianxia:text-[#F2C96B]"
            >
              <span>查看 {singlePlantAirLink.county} 空品趨勢</span>
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          ) : null}
        </div>

        {/* 遠端降級／錯誤提示 */}
        {indexFallback ? (
          <div
            role="status"
            data-testid="history-fallback-banner"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-700/60 bg-amber-100/90 px-3.5 py-2.5 text-[0.875rem] text-amber-950 castle:border-amber-400/60 castle:bg-amber-950/60 castle:text-amber-100"
          >
            <span className="inline-flex items-center gap-2 font-semibold">
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              尚未連上遠端歷史索引，目前整組顯示內建示範觀測基準（絕不混用即時與示範資料）。
            </span>
          </div>
        ) : null}

        {loadErrorCount > 0 ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-700/50 bg-red-100/90 px-3.5 py-2.5 text-[0.875rem] text-red-950 castle:border-red-400/60 castle:bg-red-950/60 castle:text-red-100"
          >
            <span>有 {loadErrorCount} 個歷史資料檔載入或驗證失敗，缺漏處已留白標示。</span>
            <button
              type="button"
              onClick={handleRetryLoad}
              className="inline-flex items-center gap-1 rounded-md border border-red-800/40 bg-white/80 px-2.5 py-1 font-bold text-red-900 hover:bg-white"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>重試</span>
            </button>
          </div>
        ) : null}

        {/* 已選電廠 Chips + 加入電廠選擇器 */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            {selectedPlantMetas.map((meta) => (
              <span
                key={meta.id}
                data-testid={`history-chip-${meta.id}`}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#B89B74] bg-[#F5ECDA] px-3 py-1 text-[0.875rem] font-bold text-[#2B1F15] castle:border-[#6A578F] castle:bg-[#271D3F] castle:text-[#F6E8CC] storybook:border-[#8FA996] storybook:bg-[#EAF1EC] storybook:text-[#2A4D38] wuxia:rounded-[3px] wuxia:border-[#2A3033] wuxia:bg-[#EFE8D9] wuxia:text-[#1F2426] xianxia:border-[#D8B872]/70 xianxia:bg-[#173242] xianxia:text-[#EFF6F6]"
              >
                <span>{meta.shortName}</span>
                {selectedPlants.length > 1 || meta.id !== POWER_HISTORY_ALL_KEY ? (
                  <button
                    type="button"
                    aria-label={`移除 ${meta.shortName}`}
                    onClick={() => handleRemovePlantChip(meta.id)}
                    className="rounded-full p-0.5 hover:bg-black/10 castle:hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-[#C6A264]"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                ) : null}
              </span>
            ))}

            <button
              type="button"
              onClick={() => setPickerOpen((v) => !v)}
              aria-expanded={pickerOpen}
              data-testid="history-plant-picker-toggle"
              className="inline-flex items-center gap-1 rounded-full border border-dashed border-[#A68964] bg-transparent px-3 py-1 text-[0.875rem] font-bold text-[#5C442E] hover:bg-[#EFE2C8] castle:border-[#7B699E] castle:text-[#D9CCED] castle:hover:bg-[#231A38] storybook:border-[#7E9685] storybook:text-[#355A44] storybook:hover:bg-[#EAF1EC] wuxia:rounded-[3px] wuxia:border-[#4A5357] wuxia:text-[#2D3538] xianxia:border-[#6FA1AE] xianxia:text-[#B9D3D6]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>選擇電廠（最多 {MAX_HISTORY_SELECTED_PLANTS} 座）</span>
            </button>
          </div>

          {pickerOpen ? (
            <div
              data-testid="history-plant-picker"
              className="rounded-xl border border-[#D4C3A5] bg-[#FAF4E8] p-3.5 castle:border-[#4B3D68] castle:bg-[#161124] storybook:border-[#D5C6AE] storybook:bg-[#FAF5EB] wuxia:rounded-[3px] wuxia:border-[#2A3033]/65 wuxia:bg-[#F5EFE2] xianxia:border-[#2E5466] xianxia:bg-[#0E1E29]"
            >
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleSelectAllTaiwan}
                  className={`rounded-lg border px-3 py-1.5 text-[0.875rem] font-bold ${
                    selectedPlants.includes(POWER_HISTORY_ALL_KEY)
                      ? 'border-[#A66A24] bg-[#2D1F14] text-[#FCE6BA] castle:border-[#D8B878] castle:bg-[#3A2857] storybook:border-[#4E6B58] storybook:bg-[#4E6B58] storybook:text-[#FDF9F0] wuxia:border-[#1F2426] wuxia:bg-[#1F2426] wuxia:text-[#FAF6EE] xianxia:border-[#F2C96B] xianxia:bg-[#1E4457] xianxia:text-[#F2C96B]'
                      : 'border-[#CDBB9E] bg-[#FFFDF7] text-[#4C3826] castle:border-[#4F406B] castle:bg-[#211A34] castle:text-[#E5DCF2] storybook:border-[#D5C6AE] storybook:bg-white storybook:text-[#3D2E25] wuxia:border-[#C5BBA8] wuxia:bg-[#FAF6EE] wuxia:text-[#1F2426] xianxia:border-[#2E5466] xianxia:bg-[#122532] xianxia:text-[#CBE0E3]'
                  }`}
                >
                  全臺總計（與單廠互斥）
                </button>
                <div className="relative flex-1 min-w-[180px]">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7A634C] castle:text-[#A99BC2]" aria-hidden="true" />
                  <input
                    type="search"
                    value={pickerQuery}
                    onChange={(e) => setPickerQuery(e.target.value)}
                    placeholder="搜尋電廠名稱或縣市…"
                    aria-label="搜尋電廠名稱或縣市"
                    className="w-full rounded-lg border border-[#CDBB9E] bg-white/90 py-1.5 pl-8 pr-3 text-[0.875rem] text-[#2B1F15] placeholder:text-[#8E7A66] castle:border-[#4F406B] castle:bg-[#211A34] castle:text-[#F6E8CC] castle:placeholder:text-[#9C8EB5] storybook:bg-[#FDF9F0] wuxia:bg-[#FAF6EE] xianxia:border-[#2E5466] xianxia:bg-[#122532] xianxia:text-[#EFF6F6]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setPickerOpen(false)}
                  className="rounded-lg border border-[#CDBB9E] px-2.5 py-1.5 text-[0.875rem] font-semibold text-[#5C442E] castle:border-[#4F406B] castle:text-[#D5C8EB] storybook:text-[#5B483D] wuxia:text-[#3A4347] xianxia:border-[#2E5466] xianxia:text-[#B9D3D6]"
                >
                  完成
                </button>
              </div>

              <div className="mt-3 space-y-2.5">
                {filteredGroups.map((group) => (
                  <div key={group.title}>
                    <p className="mb-1.5 text-[0.8125rem] font-bold text-[#7A634C] castle:text-[#B3A4CC] storybook:text-[#635044] wuxia:text-[#4A5357] xianxia:text-[#9FC2CA]">
                      {group.title}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {group.items.map((plant) => {
                        const checked = selectedPlants.includes(plant.id);
                        const disabled =
                          !checked &&
                          !selectedPlants.includes(POWER_HISTORY_ALL_KEY) &&
                          selectedPlants.length >= MAX_HISTORY_SELECTED_PLANTS;
                        return (
                          <button
                            key={plant.id}
                            type="button"
                            disabled={disabled}
                            aria-pressed={checked}
                            onClick={() => handleTogglePlant(plant.id)}
                            className={`rounded-lg border px-2.5 py-1 text-[0.875rem] font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                              checked
                                ? 'border-[#A66A24] bg-[#2D1F14] text-[#FCE6BA] castle:border-[#D8B878] castle:bg-[#3A2857] castle:text-[#F8E2B0] storybook:border-[#4E6B58] storybook:bg-[#4E6B58] storybook:text-[#FDF9F0] wuxia:border-[#1F2426] wuxia:bg-[#1F2426] wuxia:text-[#FAF6EE] xianxia:border-[#F2C96B] xianxia:bg-[#1E4457] xianxia:text-[#F2C96B]'
                                : 'border-[#D5C3A5] bg-white/80 text-[#3E2C1E] hover:bg-[#EFE2C8] castle:border-[#42345C] castle:bg-[#1F1830] castle:text-[#DDD2EC] storybook:border-[#D5C6AE] storybook:bg-[#FDF9F0] storybook:text-[#3D2E25] wuxia:border-[#CFC5B3] wuxia:bg-[#FAF6EE] wuxia:text-[#1F2426] xianxia:border-[#2E5466] xianxia:bg-[#10222E] xianxia:text-[#CBE0E3]'
                            }`}
                          >
                            {plant.shortName}
                            <span className="ml-1 text-[0.8125rem] opacity-80">·{plant.county}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>

        {/* 時間區間與自訂日期列 */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[0.875rem] font-bold text-[#6B543E] castle:text-[#C5B7DC] storybook:text-[#5B483D] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
            時間範圍：
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {RANGE_PRESETS.map((p) => {
              const active = rangePreset === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={active}
                  data-testid={`history-range-${p.id}`}
                  onClick={() => handlePresetClick(p.id)}
                  className={`rounded-lg border px-2.5 py-1 text-[0.875rem] font-bold transition-colors ${
                    active
                      ? 'border-[#A66A24] bg-[#2D1F14] text-[#FCE6BA] castle:border-[#D8B878] castle:bg-[#3A2857] castle:text-[#F8E2B0] storybook:border-[#4E6B58] storybook:bg-[#4E6B58] storybook:text-[#FDF9F0] wuxia:border-[#1F2426] wuxia:bg-[#1F2426] wuxia:text-[#FAF6EE] xianxia:border-[#F2C96B] xianxia:bg-[#1E4457] xianxia:text-[#F2C96B]'
                      : 'border-[#D5C3A5] bg-[#FAF2E2] text-[#4C3826] hover:bg-[#EFE2C8] castle:border-[#493A63] castle:bg-[#191426] castle:text-[#C9BBE0] storybook:border-[#D5C6AE] storybook:bg-[#FAF5EB] storybook:text-[#5B483D] wuxia:border-[#CFC5B3] wuxia:bg-[#FAF6EE] wuxia:text-[#3A4347] xianxia:border-[#2E5466] xianxia:bg-[#10222E] xianxia:text-[#B9D3D6]'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <Calendar className="h-4 w-4 text-[#7A634C] castle:text-[#B3A4CC]" aria-hidden="true" />
            <input
              type="date"
              aria-label="起始日期"
              value={rangePreset === 'custom' && customStart ? customStart : resolvedRange.startDate}
              min={indexFile.firstDate ?? undefined}
              max={indexFile.lastDate ?? undefined}
              onChange={(e) => handleCustomDateChange('start', e.target.value)}
              className="rounded-lg border border-[#CDBB9E] bg-white/90 px-2 py-1 font-mono text-[0.875rem] text-[#2B1F15] castle:border-[#4F406B] castle:bg-[#211A34] castle:text-[#F6E8CC] storybook:bg-[#FDF9F0] wuxia:bg-[#FAF6EE] xianxia:border-[#2E5466] xianxia:bg-[#10222E] xianxia:text-[#EFF6F6]"
            />
            <span className="text-[0.875rem] text-[#6B543E] castle:text-[#B3A4CC]">至</span>
            <input
              type="date"
              aria-label="結束日期"
              value={rangePreset === 'custom' && customEnd ? customEnd : resolvedRange.endDate}
              min={indexFile.firstDate ?? undefined}
              max={indexFile.lastDate ?? undefined}
              onChange={(e) => handleCustomDateChange('end', e.target.value)}
              className="rounded-lg border border-[#CDBB9E] bg-white/90 px-2 py-1 font-mono text-[0.875rem] text-[#2B1F15] castle:border-[#4F406B] castle:bg-[#211A34] castle:text-[#F6E8CC] storybook:bg-[#FDF9F0] wuxia:bg-[#FAF6EE] xianxia:border-[#2E5466] xianxia:bg-[#10222E] xianxia:text-[#EFF6F6]"
            />
          </div>
        </div>

        {/* 顯示模式與解析度 */}
        <div className="flex flex-wrap items-center gap-4">
          <label className="inline-flex items-center gap-2 text-[0.875rem] font-bold text-[#6B543E] castle:text-[#C5B7DC] storybook:text-[#5B483D] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
            <span>顯示模式</span>
            <select
              aria-label="顯示模式"
              data-testid="history-display-select"
              value={displayMode}
              onChange={(e) => setDisplayMode(e.target.value as PowerHistoryDisplayMode)}
              className="rounded-lg border border-[#CDBB9E] bg-white/90 px-2.5 py-1.5 text-[0.875rem] font-semibold text-[#2B1F15] castle:border-[#4F406B] castle:bg-[#211A34] castle:text-[#F6E8CC] storybook:bg-[#FDF9F0] wuxia:bg-[#FAF6EE] xianxia:border-[#2E5466] xianxia:bg-[#10222E] xianxia:text-[#EFF6F6]"
            >
              {DISPLAY_MODES.map((m) => (
                <option
                  key={m.id}
                  value={m.id}
                  disabled={m.id === 'stack_plant' && selectedPlants.length < 2}
                >
                  {m.label}
                  {m.id === 'stack_plant' && selectedPlants.length < 2 ? '（需選 2 廠以上）' : ''}
                </option>
              ))}
            </select>
          </label>

          <label className="inline-flex items-center gap-2 text-[0.875rem] font-bold text-[#6B543E] castle:text-[#C5B7DC] storybook:text-[#5B483D] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
            <span>解析度</span>
            <select
              aria-label="解析度"
              data-testid="history-resolution-select"
              value={resolution}
              onChange={(e) => {
                setResolution(e.target.value as PowerHistoryResolution);
                setBrushRange(null);
                setActivePointIdx(null);
              }}
              className="rounded-lg border border-[#CDBB9E] bg-white/90 px-2.5 py-1.5 text-[0.875rem] font-semibold text-[#2B1F15] castle:border-[#4F406B] castle:bg-[#211A34] castle:text-[#F6E8CC] storybook:bg-[#FDF9F0] wuxia:bg-[#FAF6EE] xianxia:border-[#2E5466] xianxia:bg-[#10222E] xianxia:text-[#EFF6F6]"
            >
              {RESOLUTION_OPTIONS.map((opt) => (
                <option
                  key={opt.id}
                  value={opt.id}
                  disabled={opt.id === 'hourly' && resolvedRange.spanDays > MAX_HOURLY_SPAN_DAYS}
                >
                  {opt.label}
                  {opt.id === 'hourly' && resolvedRange.spanDays > MAX_HOURLY_SPAN_DAYS
                    ? `（限 ${MAX_HOURLY_SPAN_DAYS} 天內）`
                    : ''}
                </option>
              ))}
            </select>
          </label>

          {dataLoading ? (
            <span className="text-[0.875rem] font-semibold text-[#8C6842] castle:text-[#F2C96B]">
              載入區間資料中…
            </span>
          ) : null}
        </div>

        {/* 自動降級／區間限制提示 */}
        {(dataset?.resolutionNotice || dataset?.fallbackToDailyNotice || firstMeasuredNotice) ? (
          <div className="space-y-1.5 rounded-xl border border-[#DFCEB2] bg-[#FAF3E4] px-3.5 py-2.5 text-[0.875rem] text-[#4E3B28] castle:border-[#463861] castle:bg-[#1A1429] castle:text-[#DED2EE] storybook:border-[#D5C6AE] storybook:bg-[#F5EFE2] storybook:text-[#4E3D31] wuxia:rounded-[3px] wuxia:border-[#C5BBA8] wuxia:bg-[#EFE8D9] wuxia:text-[#2D3538] xianxia:border-[#2E5466] xianxia:bg-[#10222E] xianxia:text-[#CBE0E3]">
            {dataset?.resolutionNotice ? <p>• {dataset.resolutionNotice}</p> : null}
            {dataset?.fallbackToDailyNotice ? <p>• {dataset.fallbackToDailyNotice}</p> : null}
            {firstMeasuredNotice ? <p>• {firstMeasuredNotice}</p> : null}
          </div>
        ) : null}
      </section>

      {/* 6 張 KPI 摘要卡 */}
      {kpi ? (
        <section
          aria-label="區間發電關鍵指標"
          data-testid="history-kpi-grid"
          className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3"
        >
          {/* 1. 裝置容量 */}
          <div className="desk-cardstock rounded-2xl p-4 text-left">
            <p className="text-[0.875rem] font-semibold text-[#7A634C] castle:text-[#B5A6CE] storybook:text-[#635044] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
              裝置容量
            </p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#2B1F15] castle:text-[#F6E8CC] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]">
              {kpi.capacityMW !== null ? `${formatNumber(kpi.capacityMW)} MW` : '資料不足'}
            </p>
            <p className="mt-1 text-[0.8125rem] text-[#6B543E] castle:text-[#B0A1C8] storybook:text-[#5B483D] wuxia:text-[#4A5357] xianxia:text-[#9FC2CA]">
              {kpi.hasCapacityChange && kpi.minCapacityMW !== null && kpi.maxCapacityMW !== null
                ? `區間內介於 ${formatNumber(kpi.minCapacityMW)}–${formatNumber(kpi.maxCapacityMW)} MW`
                : kpi.capacityAsOfDate
                  ? `以 ${kpi.capacityAsOfDate.replace(/-/g, '/')} 公告為準`
                  : '無共同有效容量紀錄'}
              {kpi.unratedUnits > 0 ? ` · 含 ${kpi.unratedUnits} 部未公告容量機組` : ''}
            </p>
          </div>

          {/* 2. 期間發電量 */}
          <div className="desk-cardstock rounded-2xl p-4 text-left">
            <p className="text-[0.875rem] font-semibold text-[#7A634C] castle:text-[#B5A6CE] storybook:text-[#635044] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
              期間發電量
            </p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#2B1F15] castle:text-[#F6E8CC] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]">
              {kpi.generationGWh !== null ? `${formatNumber(kpi.generationGWh, 1)} GWh` : '資料不足'}
            </p>
            <p className="mt-1 text-[0.8125rem] text-[#6B543E] castle:text-[#B0A1C8] storybook:text-[#5B483D] wuxia:text-[#4A5357] xianxia:text-[#9FC2CA]">
              有效觀測時段累積估算值（不扣抽蓄／儲能充電）
            </p>
          </div>

          {/* 3. 平均出力比（容量因數） */}
          <div className="desk-cardstock rounded-2xl p-4 text-left">
            <p className="text-[0.875rem] font-semibold text-[#7A634C] castle:text-[#B5A6CE] storybook:text-[#635044] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
              平均出力比（容量因數）
            </p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#1F6F54] castle:text-[#34D399] storybook:text-[#2D5A3E] wuxia:text-[#2D574C] xianxia:text-[#7CE0C3]">
              {kpi.capacityFactorPct !== null ? `${formatNumber(kpi.capacityFactorPct, 1)}%` : '資料不足'}
            </p>
            <p className="mt-1 text-[0.8125rem] text-[#6B543E] castle:text-[#B0A1C8] storybook:text-[#5B483D] wuxia:text-[#4A5357] xianxia:text-[#9FC2CA]">
              分母採有效時數
              {kpi.isDailyCapacityEstimate ? '（日末容量估算）' : ''}
              {kpi.excludedUnknownCapacityHours > 0
                ? ` · 已成對排除 ${formatNumber(kpi.excludedUnknownCapacityHours)} 小時未知容量`
                : ''}
            </p>
          </div>

          {/* 4. 最高逐時出力 */}
          <div className="desk-cardstock rounded-2xl p-4 text-left">
            <p className="text-[0.875rem] font-semibold text-[#7A634C] castle:text-[#B5A6CE] storybook:text-[#635044] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
              最高逐時出力
            </p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#2B1F15] castle:text-[#F6E8CC] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]">
              {kpi.maxHourlyMW !== null ? `${formatNumber(kpi.maxHourlyMW, 1)} MW` : '資料不足'}
            </p>
            <p className="mt-1 text-[0.8125rem] text-[#6B543E] castle:text-[#B0A1C8] storybook:text-[#5B483D] wuxia:text-[#4A5357] xianxia:text-[#9FC2CA]">
              {kpi.hourlyMetricsExact
                ? kpi.maxHourlyAt
                  ? `發生於 ${kpi.maxHourlyAt}${kpi.commonValidHours !== null ? `（共同有效 ${kpi.commonValidHours} 小時）` : ''}`
                  : '來自逐時原值紀錄'
                : (kpi.multiPlantNotice ?? '此區間無有效逐時紀錄')}
            </p>
          </div>

          {/* 5. 零出力時數 */}
          <div className="desk-cardstock rounded-2xl p-4 text-left">
            <p className="text-[0.875rem] font-semibold text-[#7A634C] castle:text-[#B5A6CE] storybook:text-[#635044] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
              零出力時數
            </p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#2B1F15] castle:text-[#F6E8CC] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]">
              {kpi.zeroOutputHours !== null ? `${formatNumber(kpi.zeroOutputHours)} 小時` : '資料不足'}
            </p>
            <p className="mt-1 text-[0.8125rem] text-[#6B543E] castle:text-[#B0A1C8] storybook:text-[#5B483D] wuxia:text-[#4A5357] xianxia:text-[#9FC2CA]">
              {kpi.hourlyMetricsExact
                ? '僅計成功觀測且總出力為 0 的時數，不含缺測'
                : (kpi.multiPlantNotice ?? '此區間無有效紀錄')}
            </p>
          </div>

          {/* 6. 有效資料時數 */}
          <div className="desk-cardstock rounded-2xl p-4 text-left">
            <p className="text-[0.875rem] font-semibold text-[#7A634C] castle:text-[#B5A6CE] storybook:text-[#635044] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
              有效資料時數
            </p>
            <p
              className={`mt-1 font-mono text-2xl font-bold tabular-nums ${
                kpi.isLowCoverage
                  ? 'text-[#9A3412] castle:text-[#FDBA74] storybook:text-[#9A3412] wuxia:text-[#B83B2E] xianxia:text-[#FFAE99]'
                  : 'text-[#2B1F15] castle:text-[#F6E8CC] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]'
              }`}
            >
              {formatNumber(kpi.validHours)} / {formatNumber(kpi.expectedHours)}
            </p>
            <p className="mt-1 text-[0.8125rem] text-[#6B543E] castle:text-[#B0A1C8] storybook:text-[#5B483D] wuxia:text-[#4A5357] xianxia:text-[#9FC2CA]">
              涵蓋率 {formatNumber(kpi.coveragePct, 1)}%
              {kpi.isPlantHoursUnit ? '（電廠-時數）' : ''}
              {kpi.isLowCoverage ? ' · 資料涵蓋率低於 90%' : ''}
            </p>
          </div>
        </section>
      ) : null}

      {/* 主圖表區（尚未就緒前只顯示載入提示，杜絕閃現舊資料或混源，修 H3） */}
      {!isPayloadReady ? (
        <section
          data-testid="history-loading-card"
          aria-live="polite"
          className="desk-cardstock rounded-2xl p-6 text-left"
        >
          <p className="text-base font-bold text-[#2B1F15] castle:text-[#F6E8CC] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#EFF6F6]">
            正在載入所選區間歷史資料…
          </p>
          <p className="mt-1 text-[0.9375rem] text-[#6B543E] castle:text-[#B3A4CC] storybook:text-[#5B483D] wuxia:text-[#4A5357] xianxia:text-[#B9D3D6]">
            為避免新舊索引或示範／即時來源混用，待本區間資料全數驗證完成後才繪製圖表與指標。
          </p>
        </section>
      ) : (
      <section className="desk-cardstock rounded-2xl p-4 sm:p-5 space-y-3">
        {/* 圖例與裝置容量參考線開關 */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-3 text-[0.875rem] text-[#4E3A28] castle:text-[#DDD2EC] storybook:text-[#3D2E25] wuxia:text-[#1F2426] xianxia:text-[#CBE0E3]">
            {seriesKeys.map((key, idx) => {
              const s = getSeriesMeta(key, idx);
              return (
                <span key={key} className="inline-flex items-center gap-1.5 font-semibold">
                  <span
                    className="inline-block h-3 w-3 rounded-sm shrink-0"
                    style={{ backgroundColor: s.color }}
                    aria-hidden="true"
                  />
                  <span>{s.label}</span>
                </span>
              );
            })}
            {!isShareMode ? (
              <button
                type="button"
                aria-pressed={showCapacityLine}
                onClick={() => setShowCapacityLine((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-0.5 text-[0.8125rem] font-semibold transition-colors ${
                  showCapacityLine
                    ? 'border-[#8C7558] bg-[#F5ECDA] text-[#2B1F15] castle:border-[#8E7FA8] castle:bg-[#261D3D] castle:text-[#F6E8CC] storybook:border-[#9E8B75] storybook:bg-[#EFE6D4] wuxia:border-[#2A3033] wuxia:bg-[#EFE8D9] xianxia:border-[#D8B872]/60 xianxia:bg-[#173242] xianxia:text-[#F2C96B]'
                    : 'border-transparent opacity-60 hover:opacity-90'
                }`}
              >
                <span
                  className="inline-block h-0.5 w-4 border-t-2 border-dashed"
                  style={{ borderColor: capLineColor }}
                  aria-hidden="true"
                />
                <span>裝置容量參考線</span>
              </button>
            ) : null}
          </div>

          <div className="text-[0.8125rem] font-mono text-[#6B543E] castle:text-[#B3A4CC] storybook:text-[#5B483D] wuxia:text-[#4A5357] xianxia:text-[#9FC2CA]">
            {activeView ? `${activeView.activeStartLabel} – ${activeView.activeEndLabel}` : ''}
          </div>
        </div>

        {/* 固定時點詳情條（避免遮蔽圖面） */}
        <div
          data-testid="history-focus-bar"
          className="min-h-[40px] rounded-xl border border-[#DFCEB2] bg-[#FAF3E4] px-3.5 py-2 text-[0.875rem] text-[#3D2C1E] castle:border-[#44365E] castle:bg-[#181326] castle:text-[#E5DCF2] storybook:border-[#D9CBB6] storybook:bg-[#F5EFE2] storybook:text-[#3D2E25] wuxia:rounded-[3px] wuxia:border-[#C5BBA8] wuxia:bg-[#EFE8D9] wuxia:text-[#1F2426] xianxia:border-[#2E5466] xianxia:bg-[#10222E] xianxia:text-[#EFF6F6]"
        >
          {focusedPoint ? (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <strong className="font-mono">{focusedPoint.label}</strong>
              {focusedPoint.hasCompleteData ? (
                <>
                  <span className="font-mono">
                    合計 {formatNumber(focusedPoint.totalMW, 1)} MW
                  </span>
                  {focusedPoint.capacityMW !== null ? (
                    <span className="font-mono">
                      容量 {formatNumber(focusedPoint.capacityMW)} MW
                    </span>
                  ) : null}
                  {seriesKeys.map((key, idx) => {
                    const mw = focusedPoint.bySeries[key] ?? 0;
                    if (mw <= 0) return null;
                    const pct = focusedPoint.bySeriesSharePct[key] ?? 0;
                    const s = getSeriesMeta(key, idx);
                    return (
                      <span key={key} className="font-mono">
                        {s.label} {isShareMode ? `${pct}%` : `${formatNumber(mw, 1)} MW (${pct}%)`}
                      </span>
                    );
                  })}
                </>
              ) : focusedPoint.isPartialEntity ? (
                <span className="font-semibold text-[#9A3412] castle:text-[#FDBA74]">
                  部分電廠缺測（僅 {focusedPoint.presentEntityCount} / {selectedPlants.length} 廠有資料），圖表已斷開以免誤判為零出力。
                </span>
              ) : (
                <span className="font-semibold text-[#9A3412] castle:text-[#FDBA74]">
                  此時段無有效觀測資料（缺測留白）
                </span>
              )}
            </div>
          ) : (
            <span className="text-[#6B543E] castle:text-[#B3A4CC] storybook:text-[#5B483D] wuxia:text-[#4A5357] xianxia:text-[#9FC2CA]">
              滑鼠移至圖表或聚焦後按左右方向鍵，可檢視各時段出力與燃料占比明細。
            </span>
          )}
        </div>

        {/* 純離線 SVG 堆疊面積主圖（依 ResizeObserver 實寬繪製，字級 >= 13px） */}
        <div
          ref={setChartContainerEl}
          tabIndex={0}
          role="region"
          aria-label="歷史出力堆疊面積圖，可使用左右方向鍵移動檢視時點"
          onKeyDown={handleChartKeyDown}
          className="w-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C6A264] rounded-xl"
        >
          <svg
            width={chartWidth}
            height={svgH}
            viewBox={`0 0 ${chartWidth} ${svgH}`}
            role="img"
            aria-label="選定電廠與區間之歷史出力堆疊面積圖"
            className="block max-w-full"
          >
            {/* 網格與 Y 軸刻度 */}
            {yTicks.map((tick) => {
              const y = yOf(tick);
              return (
                <g key={tick}>
                  <line
                    x1={padL}
                    y1={y}
                    x2={chartWidth - padR}
                    y2={y}
                    stroke={gridStroke}
                    strokeWidth="1"
                    strokeDasharray={tick === 0 ? undefined : '3 3'}
                  />
                  <text
                    x={padL - 8}
                    y={y + 4}
                    textAnchor="end"
                    fontSize="13"
                    fontFamily="var(--font-mono)"
                    fill={axisTextColor}
                  >
                    {isShareMode ? `${tick}%` : formatNumber(tick)}
                  </text>
                </g>
              );
            })}

            {/* 單位標示 */}
            <text
              x={padL}
              y={14}
              fontSize="13"
              fill={axisTextColor}
              fontWeight="600"
            >
              {isShareMode
                ? '各系列發電占比（%）'
                : dataset?.effectiveResolution === 'hourly'
                  ? '逐時出力（MW）'
                  : dataset?.effectiveResolution === 'monthly'
                    ? '月平均出力（MW）'
                    : '日平均出力（MW）'}
            </text>

            {/* 缺測與部分缺測區段底紋（讓讀者直覺辨識斷層而非零出力） */}
            {chartPoints.map((pt, i) => {
              if (pt.hasCompleteData) return null;
              const x = xOf(i);
              const bw = Math.max(6, chartPoints.length > 1 ? plotW / (chartPoints.length - 1) : 16);
              return (
                <rect
                  key={`gap-${pt.key}`}
                  x={Math.max(padL, x - bw / 2)}
                  y={padT}
                  width={Math.min(bw, chartWidth - padR - Math.max(padL, x - bw / 2))}
                  height={plotH}
                  fill={
                    pt.isPartialEntity
                      ? isCastle || isXianxia
                        ? '#F59E0B'
                        : '#B45309'
                      : isCastle || isXianxia
                        ? '#FFFFFF'
                        : '#2B1F15'
                  }
                  opacity={pt.isPartialEntity ? '0.16' : '0.06'}
                />
              );
            })}

            {/* 連續有效段堆疊面積圖（遇到缺測自動斷開） */}
            {contiguousRuns.map((run, runIdx) => {
              if (run.length === 1) {
                // 孤立單一有效點：改畫柱條以防面積為零看不見
                const entry = run[0];
                const x = xOf(entry.index);
                const barW = Math.max(8, Math.min(28, plotW / Math.max(4, chartPoints.length)));
                let acc = 0;
                return (
                  <g key={`solo-${runIdx}`}>
                    {seriesKeys.map((key, sIdx) => {
                      const val = isShareMode
                        ? (entry.item.bySeriesSharePct[key] ?? 0)
                        : (entry.item.bySeries[key] ?? 0);
                      if (val <= 0) return null;
                      const yBot = yOf(acc);
                      const yTop = yOf(acc + val);
                      acc += val;
                      return (
                        <rect
                          key={`${key}-${runIdx}`}
                          x={x - barW / 2}
                          y={yTop}
                          width={barW}
                          height={Math.max(1, yBot - yTop)}
                          fill={getSeriesMeta(key, sIdx).color}
                          opacity="0.88"
                        />
                      );
                    })}
                  </g>
                );
              }

              // 多點連續段：由下而上堆疊多邊形
              const bottomAccum = run.map(() => 0);
              return (
                <g key={`run-${runIdx}`}>
                  {seriesKeys.map((key, sIdx) => {
                    const topVals = run.map((entry, k) => {
                      const v = isShareMode
                        ? (entry.item.bySeriesSharePct[key] ?? 0)
                        : (entry.item.bySeries[key] ?? 0);
                      return bottomAccum[k] + v;
                    });
                    const topPath = run
                      .map(
                        (entry, k) =>
                          `${k === 0 ? 'M' : 'L'} ${xOf(entry.index).toFixed(1)} ${yOf(topVals[k]).toFixed(1)}`
                      )
                      .join(' ');
                    const botPath = [...run]
                      .reverse()
                      .map((entry, revK) => {
                        const origK = run.length - 1 - revK;
                        return `L ${xOf(entry.index).toFixed(1)} ${yOf(bottomAccum[origK]).toFixed(1)}`;
                      })
                      .join(' ');
                    for (let k = 0; k < run.length; k++) bottomAccum[k] = topVals[k];

                    return (
                      <path
                        key={`${key}-${runIdx}`}
                        d={`${topPath} ${botPath} Z`}
                        fill={getSeriesMeta(key, sIdx).color}
                        opacity="0.86"
                      />
                    );
                  })}
                </g>
              );
            })}

            {/* 裝置容量虛線參考線（未知容量處斷線） */}
            {capacityPaths.map((d, idx) => (
              <path
                key={`cap-${idx}`}
                d={d}
                fill="none"
                stroke={capLineColor}
                strokeWidth="2"
                strokeDasharray="6 4"
                opacity="0.9"
              />
            ))}

            {/* 聚焦準線 */}
            {activePointIdx !== null && chartPoints[activePointIdx] ? (
              <line
                x1={xOf(activePointIdx)}
                y1={padT}
                x2={xOf(activePointIdx)}
                y2={padT + plotH}
                stroke={isCastle ? '#FACC15' : isXianxia ? '#F2C96B' : isWuxia ? '#B83B2E' : '#B55D1B'}
                strokeWidth="2"
                strokeDasharray="3 2"
              />
            ) : null}

            {/* X 軸日期刻度 */}
            {xTickIndices.map((idx) => {
              const pt = chartPoints[idx];
              if (!pt) return null;
              return (
                <text
                  key={`tick-${pt.key}`}
                  x={xOf(idx)}
                  y={svgH - 12}
                  textAnchor={
                    idx === 0 && chartPoints.length > 1
                      ? 'start'
                      : idx === chartPoints.length - 1 && chartPoints.length > 1
                        ? 'end'
                        : 'middle'
                  }
                  fontSize="13"
                  fontFamily="var(--font-mono)"
                  fill={axisTextColor}
                >
                  {pt.shortLabel}
                </text>
              );
            })}

            {/* 互動點擊／懸停熱區 */}
            {chartPoints.map((pt, idx) => {
              const stepW = chartPoints.length > 1 ? plotW / (chartPoints.length - 1) : plotW;
              return (
                <rect
                  key={`hit-${pt.key}`}
                  x={Math.max(padL, xOf(idx) - stepW / 2)}
                  y={padT}
                  width={Math.max(4, stepW)}
                  height={plotH}
                  fill="transparent"
                  className="cursor-crosshair"
                  onMouseEnter={() => setActivePointIdx(idx)}
                  onClick={() => setActivePointIdx(idx)}
                />
              );
            })}
          </svg>
        </div>

        {/* 底部迷你縮圖雙端 Brush 區間刷選軸 */}
        {atomCount > 1 ? (
          <div className="space-y-2 pt-1">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[0.8125rem] text-[#6B543E] castle:text-[#B3A4CC] storybook:text-[#5B483D] wuxia:text-[#4A5357] xianxia:text-[#9FC2CA]">
              <span>拖曳下方縮圖兩端或選區框，可局部放大並即時重算 KPI（分享連結保存上方日期範圍）</span>
              {isBrushed ? (
                <button
                  type="button"
                  onClick={() => {
                    setBrushRange(null);
                    setActivePointIdx(null);
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-[#B89B74] px-2 py-0.5 font-bold text-[#3E2C1E] hover:bg-[#EFE2C8] castle:border-[#6A578F] castle:text-[#F6E8CC] storybook:border-[#8FA996] storybook:text-[#2A4D38] wuxia:border-[#2A3033] wuxia:text-[#1F2426] xianxia:border-[#D8B872]/60 xianxia:text-[#F2C96B]"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>重設縮放</span>
                </button>
              ) : null}
            </div>

            <div
              ref={brushTrackRef}
              data-testid="history-brush-track"
              style={{ touchAction: 'pan-y' }}
              className="relative h-11 w-full select-none overflow-hidden rounded-lg border border-[#CDBB9E] bg-[#F3E9D6] castle:border-[#4B3D68] castle:bg-[#140F22] storybook:border-[#D5C6AE] storybook:bg-[#EFE6D4] wuxia:rounded-[3px] wuxia:border-[#2A3033]/65 wuxia:bg-[#E7DFCE] xianxia:border-[#2E5466] xianxia:bg-[#0B1721]"
            >
              <svg viewBox="0 0 1000 40" preserveAspectRatio="none" className="h-full w-full" aria-hidden="true">
                <path
                  d={brushSvgPath}
                  fill={isCastle ? '#38BDF8' : isXianxia ? '#4FA8B8' : isWuxia ? '#4D7A6E' : '#3C6E94'}
                  opacity="0.45"
                />
              </svg>

              {/* 左右非選取區遮罩 */}
              <div
                className="pointer-events-none absolute inset-y-0 left-0 bg-black/28"
                style={{ width: `${brushLeftPct}%` }}
              />
              <div
                className="pointer-events-none absolute inset-y-0 right-0 bg-black/28"
                style={{ width: `${100 - brushRightPct}%` }}
              />

              {/* 中央可拖拉選取框 */}
              <div
                role="presentation"
                onPointerDown={(e) => startBrushDrag(e, 'move')}
                onPointerMove={moveBrushDrag}
                onPointerUp={endBrushDrag}
                onPointerCancel={endBrushDrag}
                style={{
                  left: `${brushLeftPct}%`,
                  width: `${Math.max(2, brushRightPct - brushLeftPct)}%`,
                }}
                className="absolute inset-y-0 cursor-grab border-y-2 border-[#B87424] bg-[#B87424]/10 active:cursor-grabbing castle:border-[#D8B878] storybook:border-[#4E6B58] wuxia:border-[#B83B2E] xianxia:border-[#F2C96B]"
              />

              {/* 左端把手（觸控熱區 >= 28px） */}
              <button
                type="button"
                aria-label="拖曳調整起始位置"
                onPointerDown={(e) => startBrushDrag(e, 'start')}
                onPointerMove={moveBrushDrag}
                onPointerUp={endBrushDrag}
                onPointerCancel={endBrushDrag}
                style={{ left: `${brushLeftPct}%` }}
                className="absolute inset-y-0 z-10 w-7 -translate-x-1/2 cursor-ew-resize bg-transparent focus-visible:outline-2 focus-visible:outline-[#C6A264]"
              >
                <span className="mx-auto block h-full w-1.5 rounded-sm bg-[#8C5619] castle:bg-[#E8C984] storybook:bg-[#4E6B58] wuxia:bg-[#B83B2E] xianxia:bg-[#F2C96B]" />
              </button>

              {/* 右端把手（觸控熱區 >= 28px） */}
              <button
                type="button"
                aria-label="拖曳調整結束位置"
                onPointerDown={(e) => startBrushDrag(e, 'end')}
                onPointerMove={moveBrushDrag}
                onPointerUp={endBrushDrag}
                onPointerCancel={endBrushDrag}
                style={{ left: `${brushRightPct}%` }}
                className="absolute inset-y-0 z-10 w-7 -translate-x-1/2 cursor-ew-resize bg-transparent focus-visible:outline-2 focus-visible:outline-[#C6A264]"
              >
                <span className="mx-auto block h-full w-1.5 rounded-sm bg-[#8C5619] castle:bg-[#E8C984] storybook:bg-[#4E6B58] wuxia:bg-[#B83B2E] xianxia:bg-[#F2C96B]" />
              </button>
            </div>

            {/* 鍵盤無障礙起迄微調滑桿 */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <label className="flex items-center gap-2 text-[0.8125rem] text-[#5C442E] castle:text-[#C5B7DC] storybook:text-[#5B483D] wuxia:text-[#4A5357] xianxia:text-[#9FC2CA]">
                <span className="whitespace-nowrap">起點</span>
                <input
                  type="range"
                  aria-label="區間起點滑桿"
                  aria-valuetext={activeView?.activeStartLabel ?? ''}
                  min={0}
                  max={Math.max(0, brushEndIdx)}
                  step={1}
                  value={brushStartIdx}
                  onChange={(e) => {
                    const nextStart = Math.min(brushEndIdx, Number(e.target.value));
                    setBrushRange({ startIdx: nextStart, endIdx: brushEndIdx });
                  }}
                  className="h-2 flex-1 cursor-pointer accent-[#B87424] castle:accent-[#D8B878] storybook:accent-[#4E6B58] wuxia:accent-[#B83B2E] xianxia:accent-[#F2C96B]"
                />
              </label>
              <label className="flex items-center gap-2 text-[0.8125rem] text-[#5C442E] castle:text-[#C5B7DC] storybook:text-[#5B483D] wuxia:text-[#4A5357] xianxia:text-[#9FC2CA]">
                <span className="whitespace-nowrap">終點</span>
                <input
                  type="range"
                  aria-label="區間終點滑桿"
                  aria-valuetext={activeView?.activeEndLabel ?? ''}
                  min={Math.min(brushStartIdx, atomCount - 1)}
                  max={Math.max(0, atomCount - 1)}
                  step={1}
                  value={brushEndIdx}
                  onChange={(e) => {
                    const nextEnd = Math.max(brushStartIdx, Number(e.target.value));
                    setBrushRange({ startIdx: brushStartIdx, endIdx: nextEnd });
                  }}
                  className="h-2 flex-1 cursor-pointer accent-[#B87424] castle:accent-[#D8B878] storybook:accent-[#4E6B58] wuxia:accent-[#B83B2E] xianxia:accent-[#F2C96B]"
                />
              </label>
            </div>
          </div>
        ) : null}

        {/* 可展開數值明細表（無障礙閱讀替代方案） */}
        <div className="border-t border-[#E4D4B9] pt-3 castle:border-[#3A2E52] storybook:border-[#DFD2BE] wuxia:border-[#6E7470]/45 xianxia:border-[#2E5466]">
          <button
            type="button"
            aria-expanded={showDataTable}
            onClick={() => setShowDataTable((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#CDBB9E] bg-[#FFF8EB] px-3 py-1.5 text-[0.875rem] font-bold text-[#4C3826] hover:bg-[#EFE2C8] castle:border-[#4F406B] castle:bg-[#1E1730] castle:text-[#E5DCF2] storybook:border-[#D5C6AE] storybook:bg-[#FAF5EB] storybook:text-[#3D2E25] wuxia:border-[#C5BBA8] wuxia:bg-[#FAF6EE] wuxia:text-[#1F2426] xianxia:border-[#2E5466] xianxia:bg-[#10222E] xianxia:text-[#CBE0E3]"
          >
            <Table2 className="h-4 w-4" aria-hidden="true" />
            <span>{showDataTable ? '收合數值明細表' : '展開數值明細表'}</span>
          </button>

          {showDataTable ? (
            <div className="mt-3 max-h-72 overflow-x-auto overflow-y-auto rounded-lg border border-[#DFCEB2] castle:border-[#3D3157] storybook:border-[#D5C6AE] wuxia:border-[#C5BBA8] xianxia:border-[#2E5466]">
              <table className="w-full border-collapse text-left text-[0.875rem]">
                <thead className="sticky top-0 bg-[#EFE2C8] text-[#2B1F15] castle:bg-[#231B36] castle:text-[#F6E8CC] storybook:bg-[#EFE6D4] storybook:text-[#3D2E25] wuxia:bg-[#E7DFCE] wuxia:text-[#1F2426] xianxia:bg-[#173242] xianxia:text-[#EFF6F6]">
                  <tr>
                    <th className="px-3 py-2 font-bold whitespace-nowrap">時間</th>
                    <th className="px-3 py-2 font-bold whitespace-nowrap">合計出力（MW）</th>
                    <th className="px-3 py-2 font-bold whitespace-nowrap">裝置容量（MW）</th>
                    <th className="px-3 py-2 font-bold whitespace-nowrap">有效／預期時數</th>
                    <th className="px-3 py-2 font-bold whitespace-nowrap">各系列出力</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4D4B9] castle:divide-[#352B4C] storybook:divide-[#DFD2BE] wuxia:divide-[#D7CEBD] xianxia:divide-[#224254]">
                  {chartPoints.map((pt) => (
                    <tr key={`row-${pt.key}`} className="bg-white/60 castle:bg-[#161124] storybook:bg-[#FAF5EB] wuxia:bg-[#FAF6EE] xianxia:bg-[#0E1E29]">
                      <td className="px-3 py-1.5 font-mono whitespace-nowrap">{pt.label}</td>
                      <td className="px-3 py-1.5 font-mono tabular-nums whitespace-nowrap">
                        {pt.hasCompleteData
                          ? formatNumber(pt.totalMW, 1)
                          : pt.isPartialEntity
                            ? `部分缺測（${pt.presentEntityCount}/${selectedPlants.length} 廠）`
                            : '缺測'}
                      </td>
                      <td className="px-3 py-1.5 font-mono tabular-nums whitespace-nowrap">
                        {pt.capacityMW !== null ? formatNumber(pt.capacityMW) : '—'}
                      </td>
                      <td className="px-3 py-1.5 font-mono tabular-nums whitespace-nowrap">
                        {pt.validHours} / {pt.expectedHours}
                      </td>
                      <td className="px-3 py-1.5 font-mono text-[0.8125rem]">
                        {pt.hasCompleteData
                          ? seriesKeys
                              .map((key, idx) => {
                                const val = pt.bySeries[key] ?? 0;
                                if (val <= 0) return null;
                                return `${getSeriesMeta(key, idx).label} ${formatNumber(val, 1)}`;
                              })
                              .filter(Boolean)
                              .join('、') || '0'
                          : pt.isPartialEntity
                            ? '部分電廠缺測，未補零合計'
                            : '缺測'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </div>

        {/* 計算公式與資料限制說明（低認知負荷收合） */}
        <ExpandableNote
          summary="歷史分析僅納入台電可直讀機組實測之 16 座代表電廠與全臺總計，缺測小時與零出力嚴格分開統計。"
          expandLabel="展開計算公式與統計標準"
          collapseLabel="收合計算公式與統計標準"
          testId="history-methodology-note"
          className="pt-1"
        >
          <ul className="list-disc space-y-1.5 pl-5 text-[0.875rem] leading-relaxed">
            <li>
              <strong>容量因數公式：</strong>
              累積發電量（MWh）除以同時具備已知裝置容量與有效觀測之「容量（MW）× 有效時數」。缺乏裝置容量的紀錄會成對排除，避免分子有電、分母無容量而失真。日／月模式採用當日最後觀測容量估算。
            </li>
            <li>
              <strong>全臺與單廠燃料分類差異：</strong>
              單廠層額外獨立列出「燃油（輕油／柴油／燃料油）」，全臺總計則維持既有 8 大能源別並將燃油併入「汽電共生與其他」。兩者均未扣除抽蓄與儲能充電用電量。
            </li>
            <li>
              <strong>為何不含區域風力／太陽能案場：</strong>
              台電開放資料僅針對 16 座代表電廠揭露明確機組實測出力，區域風光與儲能屬比例推估，故不納入單廠歷史分析。
            </li>
            <li>
              <strong>多廠同時指標限制：</strong>
              同時最高逐時出力與同時零出力時數僅能在 ≤ {MAX_HOURLY_SPAN_DAYS} 天逐時原檔且所有選廠皆有效的共同小時計算；日／月彙整模式無法還原同步性，一律誠實標示為資料不足。
            </li>
          </ul>
        </ExpandableNote>
      </section>
      )}
    </div>
  );
}
