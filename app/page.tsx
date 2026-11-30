import React, { Suspense } from 'react';
import AirQualityAtlas from '@/components/AirQualityAtlas';

function AtlasLoadingFallback() {
  return (
    <div className="walnut-desk-surface flex min-h-screen items-center justify-center px-6 text-[#FAF0DD]">
      <div className="text-center">
        <p className="font-serif text-xl font-bold text-[#F9EBD2]">島嶼氣息</p>
        <p className="mt-2 text-sm text-[#D5C3AA]">正在暖光木桌上展開臺灣立體書紙雕地圖與空品圖資…</p>
      </div>
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<AtlasLoadingFallback />}>
      <AirQualityAtlas />
    </Suspense>
  );
}
