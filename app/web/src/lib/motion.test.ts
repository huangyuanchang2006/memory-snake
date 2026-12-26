import { describe, expect, it } from 'vitest';
import type { Variant } from 'motion/react';
import {
  CONFIRM_FEEDBACK_VARIANTS,
  EASE_OUT_EXPO,
  MODAL_BACKDROP_VARIANTS,
  MODAL_PANEL_VARIANTS,
  MOTION_DURATIONS,
  SHEET_VARIANTS,
  STATUS_SWAP_VARIANTS,
  TAB_SLIDER_TRANSITION,
  TACTILE_PRESS_SCALE,
  getConfirmFeedbackVariants,
  getModalBackdropVariants,
  getModalPanelVariants,
  getSheetVariants,
  getStatusSwapVariants,
  getTabSliderTransition,
  getTactileTap,
} from './motion';

function getDuration(variant: Variant | undefined): number {
  if (!variant || typeof variant === 'function') return NaN;
  const transition = (variant as { transition?: { duration?: number } }).transition;
  return transition?.duration ?? NaN;
}

function getEase(variant: Variant | undefined): unknown {
  if (!variant || typeof variant === 'function') return undefined;
  return (variant as { transition?: { ease?: unknown } }).transition?.ease;
}

describe('motion system contract', () => {
  it('uses the natural deceleration ease-out-expo curve everywhere without bounce', () => {
    expect(EASE_OUT_EXPO).toEqual([0.16, 1, 0.3, 1]);
    expect(TACTILE_PRESS_SCALE).toBe(0.98);

    for (const variants of [
      MODAL_BACKDROP_VARIANTS,
      MODAL_PANEL_VARIANTS,
      SHEET_VARIANTS,
      STATUS_SWAP_VARIANTS,
      CONFIRM_FEEDBACK_VARIANTS,
    ]) {
      expect(getEase(variants.animate)).toEqual(EASE_OUT_EXPO);
      expect(getEase(variants.exit)).toEqual(EASE_OUT_EXPO);
    }

    expect(TAB_SLIDER_TRANSITION).toMatchObject({
      type: 'tween',
      ease: EASE_OUT_EXPO,
    });
    expect('bounce' in TAB_SLIDER_TRANSITION).toBe(false);
  });

  it('keeps exit duration strictly faster than enter duration across every surface', () => {
    expect(MOTION_DURATIONS.modalExit).toBeLessThan(MOTION_DURATIONS.modalEnter);
    expect(MOTION_DURATIONS.backdropExit).toBeLessThan(MOTION_DURATIONS.backdropEnter);
    expect(MOTION_DURATIONS.sheetExit).toBeLessThan(MOTION_DURATIONS.sheetEnter);
    expect(MOTION_DURATIONS.statusExit).toBeLessThan(MOTION_DURATIONS.statusEnter);
    expect(MOTION_DURATIONS.confirmExit).toBeLessThan(MOTION_DURATIONS.confirmEnter);
    expect(MOTION_DURATIONS.reducedExit).toBeLessThan(MOTION_DURATIONS.reducedEnter);

    for (const factory of [
      getModalBackdropVariants,
      getModalPanelVariants,
      getSheetVariants,
      getStatusSwapVariants,
      getConfirmFeedbackVariants,
    ]) {
      for (const reduced of [false, true]) {
        const variants = factory(reduced);
        const enterDuration = getDuration(variants.animate);
        const exitDuration = getDuration(variants.exit);
        expect(enterDuration).toBeGreaterThan(0);
        expect(exitDuration).toBeGreaterThan(0);
        expect(exitDuration).toBeLessThan(enterDuration);
      }
    }
  });

  it('strips spatial displacement under prefers-reduced-motion while preserving opacity transitions', () => {
    for (const factory of [
      getModalPanelVariants,
      getSheetVariants,
      getStatusSwapVariants,
      getConfirmFeedbackVariants,
    ]) {
      const normal = factory(false);
      const reduced = factory(true);

      // Normal mode includes spatial motion (y or scale).
      const normalInitial = normal.initial as Record<string, unknown>;
      expect('y' in normalInitial || 'scale' in normalInitial).toBe(true);

      // Reduced mode retains opacity transitions and strips spatial properties.
      for (const key of ['initial', 'animate', 'exit'] as const) {
        const state = reduced[key] as Record<string, unknown>;
        expect(state).toHaveProperty('opacity');
        expect(state).not.toHaveProperty('x');
        expect(state).not.toHaveProperty('y');
        expect(state).not.toHaveProperty('scale');
        expect(state).not.toHaveProperty('rotate');
      }
    }

    expect(getTabSliderTransition(true)).toEqual({ duration: 0 });

    const normalTap = getTactileTap(false) as Record<string, unknown>;
    const reducedTap = getTactileTap(true) as Record<string, unknown>;
    expect(normalTap.scale).toBe(0.98);
    expect(reducedTap).not.toHaveProperty('scale');
    expect(reducedTap).toHaveProperty('opacity');
  });
});
