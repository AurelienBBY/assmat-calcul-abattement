/**
 * RÈGLE À CONFIRMER avant toute déclaration. Repas fournis par les parents : avantage en nature, un repas par
 * jour de présence. Reprise de la maquette, absente de l'ancien outil. Le montant est rendu à part et n'entre
 * dans AUCUN total (reçu, reste imposable, déclaration).
 */
import { enfantParId } from "./contexte.ts";
import { duree } from "./abattement.ts";
import type { Enfant, Mois } from "./modele.ts";
import { centimes, type Centimes, type DateIso } from "./types.ts";

/** Montants de la maquette, à vérifier eux aussi. */
export const TARIFS_REPAS: readonly { readonly du: DateIso; readonly au: DateIso; readonly montant: Centimes }[] = [
  { du: "2025-01-01" as DateIso, au: "2025-12-31" as DateIso, montant: centimes(545) },
  { du: "2026-01-01" as DateIso, au: "2026-12-31" as DateIso, montant: centimes(550) }
];
/** null si le tarif de cette date n'est pas connu : aucun montant n'est inventé. */
export const tarifRepas = (date: DateIso): Centimes | null => TARIFS_REPAS.find((t) => t.du <= date && date <= t.au)?.montant ?? null;

/** `montant` : null si un repas a eu lieu à une date sans tarif connu. */
export interface Repas { readonly nombre: number; readonly montant: Centimes | null }
/** Une journée à l'horaire incomplet n'est pas comptée tant qu'elle n'est pas complétée. */
export function repasDuMois(mois: Mois, enfants: readonly Enfant[]): Repas {
  let nombre = 0, montant: number | null = 0;
  for (const j of mois.jours) if (j.sansAccueil === null) for (const p of j.presences) {
    if (p.absent || p.qui.type !== "enfant" || duree(p.creneaux).etat !== "ok") continue;
    if (!enfantParId(enfants, p.qui.enfant)?.repasFournis.some((r) => r.du <= j.date && (r.au === null || j.date <= r.au))) continue;
    const t = tarifRepas(j.date); nombre++;
    montant = t === null || montant === null ? null : montant + t;
  }
  return { nombre, montant: montant === null ? null : centimes(montant) };
}
export const totalRepas = (l: readonly Repas[]): Repas => ({ nombre: l.reduce((t, r) => t + r.nombre, 0), montant: l.some((r) => r.montant === null) ? null : centimes(l.reduce((t, r) => t + (r.montant ?? 0), 0)) });
