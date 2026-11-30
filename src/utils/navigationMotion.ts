import type { Transition, Variants } from 'motion/react';

export const NAV_EXIT_DURATION_S = 0.18;
export const NAV_ENTER_DURATION_S = 0.36;
export const NAV_TRANSITION_LOCK_MS = 400;

export const EASE_DECELERATE: [number, number, number, number] = [0.22, 1, 0.36, 1];
export const EASE_ACCELERATE: [number, number, number, number] = [0.4, 0, 0.2, 1];

export const SCREEN_VARIANTS: Variants = {
  initial: {
    opacity: 0,
    y: 16,
    scale: 0.988,
  },
  animate: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      duration: NAV_ENTER_DURATION_S,
      ease: EASE_DECELERATE,
    },
  },
  exit: {
    opacity: 0,
    y: -8,
    scale: 0.988,
    transition: {
      duration: NAV_EXIT_DURATION_S,
      ease: EASE_ACCELERATE,
    },
  },
};

export const POPOVER_VARIANTS: Variants = {
  initial: {
    opacity: 0,
    y: -6,
    scale: 0.96,
  },
  animate: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      duration: 0.19,
      ease: EASE_DECELERATE,
    },
  },
  exit: {
    opacity: 0,
    y: -4,
    scale: 0.97,
    transition: {
      duration: 0.14,
      ease: EASE_ACCELERATE,
    },
  },
};

export const BACKDROP_VARIANTS: Variants = {
  initial: { opacity: 0 },
  animate: {
    opacity: 1,
    transition: { duration: 0.22, ease: 'easeOut' },
  },
  exit: {
    opacity: 0,
    transition: { duration: 0.18, ease: 'easeIn' },
  },
};

export const DRAWER_VARIANTS: Variants = {
  initial: {
    opacity: 0,
    y: 24,
    scale: 0.985,
  },
  animate: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      duration: 0.28,
      ease: EASE_DECELERATE,
    },
  },
  exit: {
    opacity: 0,
    y: 16,
    scale: 0.985,
    transition: {
      duration: 0.2,
      ease: EASE_ACCELERATE,
    },
  },
};

export const NAV_INDICATOR_TRANSITION: Transition = {
  duration: 0.28,
  ease: EASE_DECELERATE,
};

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
