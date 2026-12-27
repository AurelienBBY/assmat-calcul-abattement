/**
 * Repas fournis par les parents : avantage en nature, imposable, à ajouter au reçu avant l'abattement.
 * Un forfait par enfant et par jour de présence (impots.gouv.fr, « Je suis assistante maternelle » : 5,45 € par jour en 2025 ;
 * BOFiP BOI-RSA-CHAMP-10-20-10, § 460). Rare : la plupart du temps, l'assistante maternelle fournit les repas et reçoit une indemnité.
 */
import { enfantParId } from "./contexte.ts";
import { duree } from "./abattement.ts";
import type { Annee, Enfant, Mois } from "./modele.ts";
import { centimes, type Centimes } from "./types.ts";

/** Forfait « avantage en nature nourriture, un repas » de chaque année. */
export const TARIFS_REPAS: readonly { readonly annee: number; readonly montant: Centimes }[] =
  ([[2021, 495], [2022, 500], [2023, 520], [2024, 535], [2025, 545], [2026, 550]] as const).map(([annee, m]) => ({ annee, montant: centimes(m) }));
/**
 * La valeur saisie pour l'année gagne sur la table. Année absente de la table : le forfait connu le plus proche sert, et
 * `aVerifier` le signale. Jamais bloquant.
 */
export function tarifRepas(annee: Pick<Annee, "annee" | "forfaitRepas">): { readonly montant: Centimes; readonly aVerifier: boolean } {
  if (annee.forfaitRepas !== null) return { montant: annee.forfaitRepas, aVerifier: false };
  const an = annee.annee, exact = TARIFS_REPAS.find((t) => t.annee === an);
  if (exact) return { montant: exact.montant, aVerifier: false };
  const proche = TARIFS_REPAS.reduce((a, b) => (Math.abs(b.annee - an) < Math.abs(a.annee - an) ? b : a));
  return { montant: proche.montant, aVerifier: true };
}

export interface Repas { readonly nombre: number; readonly montant: Centimes; readonly aVerifier: boolean }
/** Une journée à l'horaire incomplet n'est pas comptée tant qu'elle n'est pas complétée. */
export function repasDuMois(mois: Mois, annee: Pick<Annee, "annee" | "forfaitRepas">, enfants: readonly Enfant[]): Repas {
  const t = tarifRepas(annee); let nombre = 0;
  for (const j of mois.jours) if (j.sansAccueil === null) for (const p of j.presences) {
    if (p.absent || p.qui.type !== "enfant" || duree(p.creneaux).etat !== "ok") continue;
    if (!enfantParId(enfants, p.qui.enfant)?.repasFournis.some((r) => r.du <= j.date && (r.au === null || j.date <= r.au))) continue;
    nombre++;
  }
  return { nombre, montant: centimes(nombre * t.montant), aVerifier: nombre > 0 && t.aVerifier };
}
export const totalRepas = (l: readonly Repas[]): Repas => ({ nombre: l.reduce((t, r) => t + r.nombre, 0), montant: centimes(l.reduce((t, r) => t + r.montant, 0)), aVerifier: l.some((r) => r.aVerifier) });
