/** Les calculs du module : aucun écran, aucune date du jour, rien d'écrit. */
import type { Json, Mois } from "../../core/modele.ts";
import type { DateIso } from "../../core/types.ts";

export type Reglages = { readonly heures: number };
export const DEPART: Reglages = { heures: 9 };

/** Accepte n'importe quoi (ancienne version, fichier modifié) et rend toujours des réglages valables. */
export function lireReglages(x: Json): Reglages {
  const h = typeof x === "object" && x !== null && !Array.isArray(x) ? (x as { readonly heures?: Json }).heures : null;
  return typeof h === "number" && Number.isInteger(h) && h >= 1 && h <= 23 ? { heures: h } : DEPART;
}

/** Jours où la durée entre la première arrivée et le dernier départ atteint le réglage. Une heure manquante : jour pas compté. */
export function longuesJournees(mois: Mois, r: Reglages): readonly DateIso[] {
  return mois.jours.filter((j) => {
    if (j.sansAccueil !== null) return false;
    const c = j.presences.flatMap((p) => (p.absent ? [] : p.creneaux));
    if (!c.length || c.some((x) => x.arrivee === null || x.depart === null)) return false;
    return Math.max(...c.map((x) => x.depart ?? 0)) - Math.min(...c.map((x) => x.arrivee ?? 0)) >= r.heures * 60;
  }).map((j) => j.date);
}
