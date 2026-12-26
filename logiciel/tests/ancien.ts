/** Charge le vrai code de l'ancien outil (copie figée dans reference/) : c'est lui qui sert de juge. */
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const ancien = (): any => (require("../reference/tests/harness.cjs") as { loadApp(): unknown }).loadApp();

/** Hasard reproductible. */
export function hasard(graine: number): () => number { let s = graine >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
