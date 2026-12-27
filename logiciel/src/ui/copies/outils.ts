import type { InfoPhoto, Stockage } from "../../stockage/contrat.ts";
import { ErreurStockage } from "../../stockage/contrat.ts";
import { dateLocale, type Etat } from "../etat.svelte.ts";
import { dateComplete, heure } from "../formats.ts";
import type { Minutes } from "../../core/types.ts";

export const phraseErreur = (e: unknown): string => (e instanceof ErreurStockage ? e.message : "Un problème inattendu est survenu. Rien n'a été modifié.");

/** « 27 décembre 2026 à 14h05 », à l'heure de l'ordinateur. */
export function moment(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "date inconnue" : `${dateComplete(dateLocale(d))} à ${heure((d.getHours() * 60 + d.getMinutes()) as Minutes)}`;
}

/** Photos et saisies en cours comprises : une copie faite juste après une saisie la contient. */
export async function toutEcrire(etat: Etat): Promise<void> {
  while (etat.photosEnCours.size) await new Promise((r) => { setTimeout(r, 50); });
  await etat.enregistre();
}

/** Lecture seule, dans la file des enregistrements. L'échec est rendu à l'appelant, sans toucher à l'écran. */
export async function lireStockage<T>(etat: Etat, lire: (s: Stockage) => Promise<T>): Promise<T> {
  let fait: { readonly valeur: T } | { readonly erreur: unknown } | null = null;
  await etat.enregistrer(etat.dossier, async (s) => { try { fait = { valeur: await lire(s) }; } catch (erreur) { fait = { erreur }; } });
  const r = fait as { readonly valeur: T } | { readonly erreur: unknown } | null;
  if (r && "valeur" in r) return r.valeur;
  throw r?.erreur ?? new ErreurStockage("autre", "Les données n'ont pas pu être lues. Rien n'a été modifié.");
}
export const lirePhoto = (etat: Etat, p: InfoPhoto): Promise<Uint8Array> => lireStockage(etat, (s) => s.lirePhoto(p.annee, p.mois, p.face));
