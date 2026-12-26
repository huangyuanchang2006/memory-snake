import { useMemo } from 'react';
import { useReducedMotion, type TargetAndTransition, type Transition, type Variants } from 'motion/react';

/**
 * SnackSnake Restrained Motion System
 *
 * Motion Thesis:
 * - Focal moment: Opening a keepsake surface or entering a room settles onto the cream
 *   storybook desk like watercolor paper (`EASE_OUT_EXPO`, 260ms arrival, zero bounce)
 *   and folds away strictly faster (160ms) so returning to the companion feels effortless.
 * - Continuity: Shared-element `layoutId` tab pills glide on a critically damped tween
 *   (240ms, zero overshoot) across room and keepsake switchers; modal backdrops and
 *   sheets coordinate enter/exit beats without layout jitter.
 * - Feedback: Tactile press (`scale: 0.98`, 110ms) acknowledges taps; single-shot
 *   confirmation reveals (`confirmVariants`) mark unlock verification or PNG readiness.
 * - Budget: Compositor-only (`transform`, `opacity`), zero purposeless loops, and full
 *   `prefers-reduced-motion` parity that strips spatial displacement while preserving
 *   gentle opacity and state changes.
 */

export const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

export const TACTILE_PRESS_SCALE = 0.98;

export const MOTION_DURATIONS = {
  press: 0.11,
  modalEnter: 0.26,
  modalExit: 0.16,
  backdropEnter: 0.22,
  backdropExit: 0.15,
  sheetEnter: 0.25,
  sheetExit: 0.16,
  tabSlide: 0.24,
  statusEnter: 0.22,
  statusExit: 0.15,
  confirmEnter: 0.24,
  confirmExit: 0.15,
  reducedEnter: 0.14,
  reducedExit: 0.1,
} as const;

export function getModalBackdropVariants(reduced = false): Variants {
  return {
    initial: { opacity: 0 },
    animate: {
      opacity: 1,
      transition: {
        duration: reduced ? MOTION_DURATIONS.reducedEnter : MOTION_DURATIONS.backdropEnter,
        ease: EASE_OUT_EXPO,
      },
    },
    exit: {
      opacity: 0,
      transition: {
        duration: reduced ? MOTION_DURATIONS.reducedExit : MOTION_DURATIONS.backdropExit,
        ease: EASE_OUT_EXPO,
      },
    },
  };
}

export function getModalPanelVariants(reduced = false): Variants {
  if (reduced) {
    return {
      initial: { opacity: 0 },
      animate: {
        opacity: 1,
        transition: { duration: MOTION_DURATIONS.reducedEnter, ease: EASE_OUT_EXPO },
      },
      exit: {
        opacity: 0,
        transition: { duration: MOTION_DURATIONS.reducedExit, ease: EASE_OUT_EXPO },
      },
    };
  }
  return {
    initial: { opacity: 0, y: 12, scale: 0.985 },
    animate: {
      opacity: 1,
      y: 0,
      scale: 1,
      transition: { duration: MOTION_DURATIONS.modalEnter, ease: EASE_OUT_EXPO },
    },
    exit: {
      opacity: 0,
      y: 6,
      scale: 0.99,
      transition: { duration: MOTION_DURATIONS.modalExit, ease: EASE_OUT_EXPO },
    },
  };
}

export function getSheetVariants(reduced = false): Variants {
  if (reduced) {
    return {
      initial: { opacity: 0 },
      animate: {
        opacity: 1,
        transition: { duration: MOTION_DURATIONS.reducedEnter, ease: EASE_OUT_EXPO },
      },
      exit: {
        opacity: 0,
        transition: { duration: MOTION_DURATIONS.reducedExit, ease: EASE_OUT_EXPO },
      },
    };
  }
  return {
    initial: { opacity: 0, y: 10 },
    animate: {
      opacity: 1,
      y: 0,
      transition: { duration: MOTION_DURATIONS.sheetEnter, ease: EASE_OUT_EXPO },
    },
    exit: {
      opacity: 0,
      y: 6,
      transition: { duration: MOTION_DURATIONS.sheetExit, ease: EASE_OUT_EXPO },
    },
  };
}

export function getTabSliderTransition(reduced = false): Transition {
  if (reduced) {
    return { duration: 0 };
  }
  return {
    type: 'tween',
    duration: MOTION_DURATIONS.tabSlide,
    ease: EASE_OUT_EXPO,
  };
}

export function getStatusSwapVariants(reduced = false): Variants {
  if (reduced) {
    return {
      initial: { opacity: 0 },
      animate: {
        opacity: 1,
        transition: { duration: MOTION_DURATIONS.reducedEnter, ease: EASE_OUT_EXPO },
      },
      exit: {
        opacity: 0,
        transition: { duration: MOTION_DURATIONS.reducedExit, ease: EASE_OUT_EXPO },
      },
    };
  }
  return {
    initial: { opacity: 0, y: 4 },
    animate: {
      opacity: 1,
      y: 0,
      transition: { duration: MOTION_DURATIONS.statusEnter, ease: EASE_OUT_EXPO },
    },
    exit: {
      opacity: 0,
      y: -3,
      transition: { duration: MOTION_DURATIONS.statusExit, ease: EASE_OUT_EXPO },
    },
  };
}

export function getConfirmFeedbackVariants(reduced = false): Variants {
  if (reduced) {
    return {
      initial: { opacity: 0 },
      animate: {
        opacity: 1,
        transition: { duration: MOTION_DURATIONS.reducedEnter, ease: EASE_OUT_EXPO },
      },
      exit: {
        opacity: 0,
        transition: { duration: MOTION_DURATIONS.reducedExit, ease: EASE_OUT_EXPO },
      },
    };
  }
  return {
    initial: { opacity: 0, y: 4, scale: 0.97 },
    animate: {
      opacity: 1,
      y: 0,
      scale: 1,
      transition: { duration: MOTION_DURATIONS.confirmEnter, ease: EASE_OUT_EXPO },
    },
    exit: {
      opacity: 0,
      scale: 0.985,
      transition: { duration: MOTION_DURATIONS.confirmExit, ease: EASE_OUT_EXPO },
    },
  };
}

export function getTactileTap(reduced = false): TargetAndTransition {
  if (reduced) {
    return {
      opacity: 0.88,
      transition: { duration: MOTION_DURATIONS.press, ease: EASE_OUT_EXPO },
    };
  }
  return {
    scale: TACTILE_PRESS_SCALE,
    transition: { duration: MOTION_DURATIONS.press, ease: EASE_OUT_EXPO },
  };
}

export const MODAL_BACKDROP_VARIANTS = getModalBackdropVariants(false);
export const MODAL_PANEL_VARIANTS = getModalPanelVariants(false);
export const SHEET_VARIANTS = getSheetVariants(false);
export const TAB_SLIDER_TRANSITION = getTabSliderTransition(false);
export const STATUS_SWAP_VARIANTS = getStatusSwapVariants(false);
export const CONFIRM_FEEDBACK_VARIANTS = getConfirmFeedbackVariants(false);
export const TACTILE_TAP = getTactileTap(false);

export function useRestrainedMotion() {
  const prefersReduced = Boolean(useReducedMotion());
  return useMemo(
    () => ({
      reduced: prefersReduced,
      backdropVariants: getModalBackdropVariants(prefersReduced),
      panelVariants: getModalPanelVariants(prefersReduced),
      sheetVariants: getSheetVariants(prefersReduced),
      tabTransition: getTabSliderTransition(prefersReduced),
      statusVariants: getStatusSwapVariants(prefersReduced),
      confirmVariants: getConfirmFeedbackVariants(prefersReduced),
      tap: getTactileTap(prefersReduced),
    }),
    [prefersReduced],
  );
}
