/**
 * Repas fournis par les parents : avantage en nature, imposable, à ajouter au reçu avant l'abattement.
 * Un forfait par enfant et par jour de présence (impots.gouv.fr, « Je suis assistante maternelle » : 5,45 € par jour en 2025 ;
 * BOFiP BOI-RSA-CHAMP-10-20-10, § 460). Rare : la plupart du temps, l'assistante maternelle fournit les repas et reçoit une indemnité.
 */
import { enfantParId } from "./contexte.ts";
import { duree } from "./abattement.ts";
import type { Enfant, Mois } from "./modele.ts";
import { centimes, type Centimes, type DateIso } from "./types.ts";

/** Forfait « avantage en nature nourriture, un repas » de chaque année. */
export const TARIFS_REPAS: readonly { readonly annee: number; readonly montant: Centimes }[] =
  ([[2021, 495], [2022, 500], [2023, 520], [2024, 535], [2025, 545], [2026, 550]] as const).map(([annee, m]) => ({ annee, montant: centimes(m) }));
/** Année absente de la table : le forfait connu le plus proche sert, et `aVerifier` le signale. Jamais bloquant. */
export function tarifRepas(date: DateIso): { readonly montant: Centimes; readonly aVerifier: boolean } {
  const an = Number(date.slice(0, 4)), exact = TARIFS_REPAS.find((t) => t.annee === an);
  if (exact) return { montant: exact.montant, aVerifier: false };
  const proche = TARIFS_REPAS.reduce((a, b) => (Math.abs(b.annee - an) < Math.abs(a.annee - an) ? b : a));
  return { montant: proche.montant, aVerifier: true };
}

export interface Repas { readonly nombre: number; readonly montant: Centimes; readonly aVerifier: boolean }
/** Une journée à l'horaire incomplet n'est pas comptée tant qu'elle n'est pas complétée. */
export function repasDuMois(mois: Mois, enfants: readonly Enfant[]): Repas {
  let nombre = 0, montant = 0, aVerifier = false;
  for (const j of mois.jours) if (j.sansAccueil === null) for (const p of j.presences) {
    if (p.absent || p.qui.type !== "enfant" || duree(p.creneaux).etat !== "ok") continue;
    if (!enfantParId(enfants, p.qui.enfant)?.repasFournis.some((r) => r.du <= j.date && (r.au === null || j.date <= r.au))) continue;
    const t = tarifRepas(j.date); nombre++; montant += t.montant; aVerifier ||= t.aVerifier;
  }
  return { nombre, montant: centimes(montant), aVerifier };
}
export const totalRepas = (l: readonly Repas[]): Repas => ({ nombre: l.reduce((t, r) => t + r.nombre, 0), montant: centimes(l.reduce((t, r) => t + r.montant, 0)), aVerifier: l.some((r) => r.aVerifier) });
