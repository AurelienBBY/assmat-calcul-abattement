/** Ce que les écrans du module lisent. Aucun calcul ici : tout vient de `calcul.ts`. */
import type { DateIso, Minutes } from "../../core/types.ts";
import type { Etat } from "../../ui/etat.svelte.ts";
import { duree, heure } from "../../ui/formats.ts";
import type { MoisOuvert } from "../../ui/saisie/ouvert.svelte.ts";
import type { Note } from "../ecrans.ts";
import { heuresDeLAnnee, heuresDuMois, journee, type HeuresSup, type Regle } from "./calcul.ts";
import { lireReglages, regleDe, type Reglages } from "./regles.ts";

export const reglagesDe = (etat: Etat): Reglages => lireReglages(etat.modules.reglages("heures-sup"));
/** null : aucune règle choisie, aucun chiffre à montrer. */
export const regle = (etat: Etat): Regle | null => regleDe(reglagesDe(etat));
/** Les jours à venir ne comptent pas encore. */
export const heuresDe = (o: MoisOuvert, r: Regle): HeuresSup => heuresDuMois(o.etat.dossier.mois, o.annee, o.numero, r, o.ctx.aujourdhui);
/** Mois clôturés seulement. */
export const heuresAnnee = (etat: Etat, annee: number, r: Regle): number => heuresDeLAnnee(etat.dossier.mois, annee, r, null, true);

/** Jour par jour, jours à venir compris : ce qui est prévu se voit tout de suite. */
export function notes(o: MoisOuvert): ReadonlyMap<DateIso, Note> {
  const r = regle(o.etat), out = new Map<DateIso, Note>(); if (!r) return out;
  const parJour = new Map<DateIso, number>();
  for (const l of heuresDuMois(o.etat.dossier.mois, o.annee, o.numero, r, null).lignes) parJour.set(l.date, (parJour.get(l.date) ?? 0) + l.duesMinutes);
  for (const [date, n] of parJour) out.set(date, { court: `+${heure(n as Minutes)}`, moyen: `+${duree(n)} sup.`, long: `${duree(n)} supplémentaires`, fiche: duree(n) });
  for (const j of o.mois.jours) if (journee(j, r).etat === "incomplet") out.set(j.date, { court: "", moyen: "", long: "", fiche: "à compléter" });
  return out;
}
