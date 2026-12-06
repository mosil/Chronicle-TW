import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeEffectiveSvgFontSize,
  estimateSvgPillMetrics,
  estimateTextUnits,
  getFontScaleMultiplier,
  layoutMapLabels,
} from './map-label-layout';

test('getFontScaleMultiplier and computeEffectiveSvgFontSize scale proportionally across 3 tiers', () => {
  assert.equal(getFontScaleMultiplier('normal'), 1);
  assert.equal(getFontScaleMultiplier('large'), 1.125);
  assert.equal(getFontScaleMultiplier('xlarge'), 1.25);

  const normalSize = computeEffectiveSvgFontSize(10, 'normal', { detailScale: 0.8 });
  const largeSize = computeEffectiveSvgFontSize(10, 'large', { detailScale: 0.8 });
  const xlargeSize = computeEffectiveSvgFontSize(10, 'xlarge', { detailScale: 0.8 });

  assert.equal(normalSize, 8);
  assert.equal(largeSize, 9);
  assert.equal(xlargeSize, 10);
});

test('estimateSvgPillMetrics expands cleanly for CJK text and larger font scales', () => {
  const unitsCjk = estimateTextUnits('紙鶴滑翔・空氣清新');
  const unitsAscii = estimateTextUnits('AQI 102');
  assert.ok(unitsCjk > unitsAscii);

  const pillNormal = estimateSvgPillMetrics('紙鶴滑翔・空氣清新', 10);
  const pillXlarge = estimateSvgPillMetrics('紙鶴滑翔・空氣清新', 12.5);

  assert.ok(pillXlarge.width > pillNormal.width);
  assert.ok(pillXlarge.height > pillNormal.height);
  assert.ok(pillXlarge.width >= pillXlarge.textWidth + pillXlarge.padX * 2 - 0.2);
});

test('layoutMapLabels prevents bounding box overlap on dense Taichung stations', () => {
  // 模擬臺中密集測站（忠明、西屯、大里、沙鹿）於特大字級下的緊密錨點
  const items = [
    { id: 'zhongming', anchorX: 100, anchorY: 100, text: '忠明', fontSize: 12, priority: 95 },
    { id: 'xitun', anchorX: 104, anchorY: 102, text: '西屯', fontSize: 12, priority: 90 },
    { id: 'dali', anchorX: 102, anchorY: 106, text: '大里', fontSize: 12, priority: 85 },
    { id: 'shalu', anchorX: 98, anchorY: 103, text: '沙鹿', fontSize: 12, priority: 70 },
    { id: 'fengyuan', anchorX: 103, anchorY: 99, text: '豐原', fontSize: 12, priority: 60 },
  ];

  const placed = layoutMapLabels(items, {
    anchorGap: 6,
    collisionPadding: 2,
    bounds: { minX: 40, maxX: 160, minY: 40, maxY: 160 },
  });

  assert.equal(placed.length, 5);
  // 最高優先級（忠明）必須保留完整膠囊
  const zhongming = placed.find((p) => p.id === 'zhongming');
  assert.ok(zhongming && !zhongming.compact);

  // 所有非 compact 標籤彼此之間不可重疊
  const fullLabels = placed.filter((p) => !p.compact);
  assert.ok(fullLabels.length >= 2);
  for (let i = 0; i < fullLabels.length; i++) {
    for (let j = i + 1; j < fullLabels.length; j++) {
      const a = fullLabels[i];
      const b = fullLabels[j];
      const overlaps = !(
        a.boxX + a.width <= b.boxX ||
        b.boxX + b.width <= a.boxX ||
        a.boxY + a.height <= b.boxY ||
        b.boxY + b.height <= a.boxY
      );
      assert.equal(overlaps, false, `標籤 ${a.id} 與 ${b.id} 不應重疊`);
    }
  }
});

test('layoutMapLabels falls back to compact mode when bounded space is completely saturated', () => {
  const items = [
    { id: 'a', anchorX: 50, anchorY: 50, text: '臺中市忠明測站', fontSize: 14, priority: 100 },
    { id: 'b', anchorX: 50, anchorY: 50, text: '臺中市西屯測站', fontSize: 14, priority: 80 },
    { id: 'c', anchorX: 50, anchorY: 50, text: '臺中市大里測站', fontSize: 14, priority: 60 },
  ];

  const placed = layoutMapLabels(items, {
    anchorGap: 4,
    bounds: { minX: 0, maxX: 100, minY: 0, maxY: 85 },
  });

  const compactItems = placed.filter((p) => p.compact);
  assert.ok(compactItems.length >= 1, '極端狹窄空間應將次要測站折疊為 compact 標記');
});
