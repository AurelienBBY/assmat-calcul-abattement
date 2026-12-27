import { vivants } from "../core/contexte.ts";
import type { Dossier } from "../core/modele.ts";
import type { InfoPhoto } from "./contrat.ts";
import type { CopieFaite } from "./copies.ts";

/** Sans copie depuis ce nombre de jours, alors que quelque chose a changé : le rappel s'affiche. */
export const RAPPEL_JOURS = 30, RAPPEL_PREMIERE = 7;
const JOUR = 86_400_000;

export type RappelCopie = { readonly genre: "jamais" } | { readonly genre: "ancienne"; readonly jours: number };
/**
 * Rappel discret de l'accueil ; null s'il n'y a rien à dire. Rien n'a changé depuis la dernière copie : pas de rappel.
 * `maintenant` : date et heure ISO, comme `contexte.maintenant`.
 */
export function rappelCopie(d: Dossier, photos: readonly InfoPhoto[], derniere: CopieFaite | null, maintenant: string): RappelCopie | null {
  const dates = [...d.mois, ...d.annees, ...d.absences, ...d.enfants, ...photos].map((x) => Date.parse(x.modifieLe)).filter(Number.isFinite), fin = Date.parse(maintenant);
  if (!dates.length || (!vivants(d.mois).length && !vivants(d.enfants).length)) return null;
  if (!derniere) return fin - Math.min(...dates) >= RAPPEL_PREMIERE * JOUR ? { genre: "jamais" } : null;
  const le = Date.parse(derniere.le), jours = Math.floor((fin - le) / JOUR);
  return jours >= RAPPEL_JOURS && dates.some((x) => x > le) ? { genre: "ancienne", jours } : null;
}
