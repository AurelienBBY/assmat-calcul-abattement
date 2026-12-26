import type { Creneau, Jour } from "./modele.ts";

/** Au-delà de 10 h dans la journée, toute demi-heure commencée est due. Jour sans enfant : toute la réunion compte. */
export const SEUIL = 600, PAS = 30;

export type HeuresSup = { readonly etat: "aucune" | "incomplet" } | { readonly etat: "ok"; readonly totalMinutes: number; readonly duesMinutes: number };

function union(l: readonly (readonly [number, number])[]): [number, number][] {
  const out: [number, number][] = [];
  for (const [a, b] of [...l].sort((x, y) => x[0] - y[0])) {
    const dernier = out[out.length - 1];
    if (dernier && a <= dernier[1]) dernier[1] = Math.max(dernier[1], b); else out.push([a, b]);
  }
  return out;
}
const bornes = (c: Creneau): readonly [number, number] | null => (c.arrivee === null || c.depart === null || c.depart <= c.arrivee ? null : [c.arrivee, c.depart]);

export function heuresSup(jour: Jour): HeuresSup {
  if (jour.sansAccueil !== null) return { etat: "aucune" };
  let debut = Infinity, fin = -Infinity;
  for (const p of jour.presences) {
    if (p.absent) continue;
    for (const c of p.creneaux) {
      if (c.arrivee === null && c.depart === null) continue;
      const b = bornes(c); if (!b) return { etat: "incomplet" };
      debut = Math.min(debut, b[0]); fin = Math.max(fin, b[1]);
    }
  }
  const reunions: (readonly [number, number])[] = [];
  for (const c of jour.reunions) { const b = bornes(c); if (!b) return { etat: "incomplet" }; reunions.push(b); }
  const enfants = fin > debut;
  if (!enfants && !reunions.length) return { etat: "aucune" };
  let total = enfants ? fin - debut : 0;
  for (const [a, b] of union(reunions)) total += b - a - (enfants ? Math.max(0, Math.min(b, fin) - Math.max(a, debut)) : 0);
  const plus = enfants ? Math.max(0, total - SEUIL) : total;
  return { etat: "ok", totalMinutes: total, duesMinutes: Math.ceil(plus / PAS) * PAS };
}
