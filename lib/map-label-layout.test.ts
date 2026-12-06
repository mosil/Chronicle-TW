import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeEffectiveSvgFontSize,
  estimateSvgPillMetrics,
  estimateTextUnits,
  getFontScaleMultiplier,
  layoutMapLabels,
} from './map-label-layout';

test('getFontScaleMultiplier and computeEffectiveSvgFontSize scale visibly across 3 tiers', () => {
  assert.equal(getFontScaleMultiplier('normal'), 1);
  assert.equal(getFontScaleMultiplier('large'), 1.22);
  assert.equal(getFontScaleMultiplier('xlarge'), 1.45);

  const normalSize = computeEffectiveSvgFontSize(10, 'normal', { detailScale: 0.8 });
  const largeSize = computeEffectiveSvgFontSize(10, 'large', { detailScale: 0.8 });
  const xlargeSize = computeEffectiveSvgFontSize(10, 'xlarge', { detailScale: 0.8 });

  assert.equal(normalSize, 8);
  assert.equal(largeSize, 9.76);
  assert.equal(xlargeSize, 11.6);
  assert.ok(normalSize < largeSize && largeSize < xlargeSize);
});

test('effectiveFontSize and SVG pill dimensions strictly grow from normal -> large -> xlarge', () => {
  const samples = [
    { label: '沙鹿 88', baseSize: 9.4, detailScale: 0.62, maxSize: 20 },
    { label: '通霄 78%', baseSize: 11.5, detailScale: 1, maxSize: 20 },
    { label: '紙鶴滑翔・空氣清新', baseSize: 8.6, detailScale: 0.9, maxSize: 18 },
  ];

  for (const sample of samples) {
    const fNormal = computeEffectiveSvgFontSize(sample.baseSize, 'normal', {
      detailScale: sample.detailScale,
      maxSize: sample.maxSize,
    });
    const fLarge = computeEffectiveSvgFontSize(sample.baseSize, 'large', {
      detailScale: sample.detailScale,
      maxSize: sample.maxSize,
    });
    const fXlarge = computeEffectiveSvgFontSize(sample.baseSize, 'xlarge', {
      detailScale: sample.detailScale,
      maxSize: sample.maxSize,
    });

    assert.ok(
      fNormal < fLarge && fLarge < fXlarge,
      `${sample.label} 字級應嚴格遞增 (${fNormal} < ${fLarge} < ${fXlarge})`
    );
    assert.ok(
      fXlarge / fNormal >= 1.4,
      `${sample.label} 特大字級應明顯放大（至少 1.4 倍，實際 ${(fXlarge / fNormal).toFixed(2)}）`
    );

    const pNormal = estimateSvgPillMetrics(sample.label, fNormal);
    const pLarge = estimateSvgPillMetrics(sample.label, fLarge);
    const pXlarge = estimateSvgPillMetrics(sample.label, fXlarge);

    assert.ok(pNormal.width < pLarge.width && pLarge.width < pXlarge.width);
    assert.ok(pNormal.height < pLarge.height && pLarge.height < pXlarge.height);
    assert.ok(pXlarge.width >= pXlarge.textWidth + pXlarge.padX * 2 - 0.2);
  }
});

test('estimateSvgPillMetrics expands cleanly for CJK text and larger font scales', () => {
  const unitsCjk = estimateTextUnits('紙鶴滑翔・空氣清新');
  const unitsAscii = estimateTextUnits('AQI 102');
  assert.ok(unitsCjk > unitsAscii);

  const pillNormal = estimateSvgPillMetrics('紙鶴滑翔・空氣清新', 10);
  const pillXlarge = estimateSvgPillMetrics('紙鶴滑翔・空氣清新', 14.5);

  assert.ok(pillXlarge.width > pillNormal.width);
  assert.ok(pillXlarge.height > pillNormal.height);
  assert.ok(pillXlarge.width >= pillXlarge.textWidth + pillXlarge.padX * 2 - 0.2);
});

test('layoutMapLabels prevents bounding box overlap on dense Taichung stations at xlarge', () => {
  const xlargeFont = computeEffectiveSvgFontSize(9.4, 'xlarge', { detailScale: 0.88 });
  const items = [
    { id: 'zhongming', anchorX: 100, anchorY: 100, text: '忠明 82', fontSize: xlargeFont, priority: 95 },
    { id: 'xitun', anchorX: 104, anchorY: 102, text: '西屯 79', fontSize: xlargeFont, priority: 90 },
    { id: 'dali', anchorX: 102, anchorY: 106, text: '大里 76', fontSize: xlargeFont, priority: 85 },
    { id: 'shalu', anchorX: 98, anchorY: 103, text: '沙鹿 88', fontSize: xlargeFont, priority: 70 },
    { id: 'fengyuan', anchorX: 103, anchorY: 99, text: '豐原 84', fontSize: xlargeFont, priority: 60 },
  ];

  const placed = layoutMapLabels(items, {
    anchorGap: 6,
    collisionPadding: 2,
    bounds: { minX: 40, maxX: 165, minY: 40, maxY: 165 },
  });

  assert.equal(placed.length, 5);
  const zhongming = placed.find((p) => p.id === 'zhongming');
  assert.ok(zhongming && !zhongming.compact);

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
