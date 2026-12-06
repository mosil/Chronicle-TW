import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHARACTER_POPOVER_PAGES,
  DEFAULT_CHARACTER_POPOVER_PAGE,
  POPOVER_SWIPE_THRESHOLD_PX,
  getPopoverPageMeta,
  resolvePopoverPageForKey,
  resolvePopoverSwipe,
  stepPopoverPage,
} from './popover-pager';

test('default popover page starts on page 0 (生活行動建議)', () => {
  assert.equal(DEFAULT_CHARACTER_POPOVER_PAGE, 0);
  assert.equal(CHARACTER_POPOVER_PAGES.length, 2);
  assert.equal(getPopoverPageMeta(0).id, 'activities');
  assert.equal(getPopoverPageMeta(0).tabLabel, '生活建議');
  assert.equal(getPopoverPageMeta(1).id, 'metrics');
  assert.equal(getPopoverPageMeta(1).tabLabel, '體感指標');
});

test('resolvePopoverSwipe switches pages only on clear horizontal swipes exceeding 40px', () => {
  assert.equal(POPOVER_SWIPE_THRESHOLD_PX, 40);

  // 向左滑動超過 40px -> 第 2 頁
  assert.equal(resolvePopoverSwipe(-55, 8, 0), 1);
  // 已在第 2 頁仍向左滑 -> 保持第 2 頁
  assert.equal(resolvePopoverSwipe(-70, 5, 1), 1);
  // 向右滑動超過 40px -> 切回第 1 頁
  assert.equal(resolvePopoverSwipe(52, -10, 1), 0);
  // 已在第 1 頁仍向右滑 -> 保持第 1 頁
  assert.equal(resolvePopoverSwipe(60, 0, 0), 0);

  // 未超過門檻（<= 40px）-> 不換頁
  assert.equal(resolvePopoverSwipe(-40, 0, 0), 0);
  assert.equal(resolvePopoverSwipe(39, 0, 1), 1);

  // 垂直滑動幅度大於或等於水平位移（|dy| >= |dx|）-> 避免誤觸，不換頁
  assert.equal(resolvePopoverSwipe(-55, 60, 0), 0);
  assert.equal(resolvePopoverSwipe(50, -50, 1), 1);

  // 非有限數值防呆
  assert.equal(resolvePopoverSwipe(Number.NaN, 0, 0), 0);
});

test('stepPopoverPage and resolvePopoverPageForKey handle arrow buttons and keyboard navigation', () => {
  assert.equal(stepPopoverPage(0, 1), 1);
  assert.equal(stepPopoverPage(1, 1), 1);
  assert.equal(stepPopoverPage(1, -1), 0);
  assert.equal(stepPopoverPage(0, -1), 0);

  assert.equal(resolvePopoverPageForKey('ArrowRight', 0), 1);
  assert.equal(resolvePopoverPageForKey('ArrowLeft', 1), 0);
  assert.equal(resolvePopoverPageForKey('Home', 1), 0);
  assert.equal(resolvePopoverPageForKey('End', 0), 1);
  assert.equal(resolvePopoverPageForKey('Escape', 0), null);
  assert.equal(resolvePopoverPageForKey('Enter', 1), null);
});
