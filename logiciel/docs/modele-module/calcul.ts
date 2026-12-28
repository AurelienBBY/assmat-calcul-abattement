/** Les calculs du module : aucun écran, aucune date du jour, rien d'écrit. */
import { duree } from "../../core/abattement.ts";
import type { Json, Mois } from "../../core/modele.ts";
import type { DateIso } from "../../core/types.ts";

export type Reglages = { readonly heures: number };
export const DEPART: Reglages = { heures: 9 };

/** Accepte n'importe quoi (ancienne version, fichier modifié) et rend toujours des réglages valables. */
export function lireReglages(x: Json): Reglages {
  const h = typeof x === "object" && x !== null && !Array.isArray(x) ? (x as { readonly heures?: Json }).heures : null;
  return typeof h === "number" && Number.isInteger(h) && h >= 1 && h <= 23 ? { heures: h } : DEPART;
}

export interface Compte { readonly longues: readonly DateIso[]; /** Horaires à compléter : à dire, pas à compter. */ readonly incomplets: readonly DateIso[] }
/**
 * Longue journée : de la première arrivée au dernier départ.
 * Le mois en cours contient des jours prévus : on ne compte que ceux d'avant aujourd'hui, sauf si les présences sont validées.
 */
export function longuesJournees(mois: Mois, r: Reglages, aujourdhui: DateIso): Compte {
  const longues: DateIso[] = [], incomplets: DateIso[] = [];
  for (const j of mois.jours) {
    if (j.sansAccueil !== null || (j.date >= aujourdhui && !mois.presencesValidees)) continue;
    const presents = j.presences.flatMap((p) => (p.absent ? [] : [p.creneaux]));
    if (!presents.length) continue;
    if (presents.some((c) => duree(c).etat !== "ok")) { incomplets.push(j.date); continue; }
    const c = presents.flat(), debut = Math.min(...c.map((x) => x.arrivee ?? 1440)), fin = Math.max(...c.map((x) => x.depart ?? 0));
    if (fin - debut >= r.heures * 60) longues.push(j.date);
  }
  return { longues, incomplets };
}
