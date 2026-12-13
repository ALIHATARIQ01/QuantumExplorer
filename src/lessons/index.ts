import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

/**
 * Lesson components, code-split so each lesson loads on demand.
 * Keys are lesson ids from LESSONS in meta.ts.
 */
export const LESSON_COMPONENTS: Record<number, LazyExoticComponent<ComponentType>> = {
  1: lazy(() => import('./Lesson1Qubit')),
  2: lazy(() => import('./Lesson2Gates')),
  3: lazy(() => import('./Lesson3Phase')),
  4: lazy(() => import('./Lesson4Interference')),
  5: lazy(() => import('./Lesson5Measurement')),
  6: lazy(() => import('./Lesson6TwoQubits')),
  7: lazy(() => import('./Lesson7Entanglement')),
  8: lazy(() => import('./Lesson8Chsh')),
  9: lazy(() => import('./Lesson9CircuitBuilder')),
  10: lazy(() => import('./Lesson10Superdense')),
  11: lazy(() => import('./Lesson11Teleportation')),
  12: lazy(() => import('./Lesson12Bb84')),
  13: lazy(() => import('./Lesson13DeutschJozsa')),
  14: lazy(() => import('./Lesson14Grover')),
  15: lazy(() => import('./Lesson15Qft')),
  16: lazy(() => import('./Lesson16Noise')),
  17: lazy(() => import('./Lesson17ErrorCorrection')),
  18: lazy(() => import('./Lesson18Vqe')),
  19: lazy(() => import('./Lesson19Challenge')),
  20: lazy(() => import('./Lesson20Ghz')),
  21: lazy(() => import('./Lesson21Swap')),
  22: lazy(() => import('./Lesson22QftBuild')),
};

export { LESSONS, lessonById, type LessonMeta } from './meta';
