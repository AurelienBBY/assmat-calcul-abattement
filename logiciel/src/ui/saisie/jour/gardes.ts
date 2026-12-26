/**
 * Heures d'un enfant avant de le noter absent, pour les retrouver en revenant à « Présent ». Rattachées à l'absence
 * elle-même : une absence relue, restaurée ou annulée n'en retrouve jamais d'anciennes.
 */
import type { Creneau, Presence } from "../../../core/modele.ts";
const avant = new WeakMap<Presence, readonly Creneau[]>();
export const garder = (absence: Presence, creneaux: readonly Creneau[]): void => { avant.set(absence, creneaux); };
export const gardes = (absence: Presence): readonly Creneau[] | undefined => avant.get(absence);
