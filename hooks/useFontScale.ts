'use client';

import { useCallback, useEffect, useSyncExternalStore } from 'react';
import {
  applyFontScaleToDocument,
  FONT_SCALE_CHANGE_EVENT,
  getNextFontScale,
  readUserPreferences,
  USER_PREFERENCES_STORAGE_KEY,
  writeUserPreferences,
  type FontScaleId,
} from '@/lib/preferences';

function subscribeFontScale(onStoreChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {};

  const handleCustom = () => onStoreChange();
  const handleStorage = (event: StorageEvent) => {
    if (!event.key || event.key === USER_PREFERENCES_STORAGE_KEY) {
      onStoreChange();
    }
  };

  window.addEventListener(FONT_SCALE_CHANGE_EVENT, handleCustom);
  window.addEventListener('storage', handleStorage);
  return () => {
    window.removeEventListener(FONT_SCALE_CHANGE_EVENT, handleCustom);
    window.removeEventListener('storage', handleStorage);
  };
}

function getFontScaleSnapshot(): FontScaleId {
  return readUserPreferences().fontScale;
}

function getServerFontScaleSnapshot(): FontScaleId {
  return 'normal';
}

export function useFontScale() {
  const fontScale = useSyncExternalStore(
    subscribeFontScale,
    getFontScaleSnapshot,
    getServerFontScaleSnapshot
  );

  useEffect(() => {
    applyFontScaleToDocument(fontScale);
  }, [fontScale]);

  const setFontScale = useCallback((nextScale: FontScaleId) => {
    writeUserPreferences({ fontScale: nextScale });
  }, []);

  const cycleFontScale = useCallback(() => {
    const current = readUserPreferences().fontScale;
    writeUserPreferences({ fontScale: getNextFontScale(current) });
  }, []);

  return {
    fontScale,
    setFontScale,
    cycleFontScale,
  };
}
