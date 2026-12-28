/**
 * Réunions : rangées dans `jour.reunions`, comme avant les modules. Elles n'ont aucun effet sur la déclaration : les changer ne retire ni la
 * validation des présences ni la relecture des semaines. Un mois clôturé reste fermé, comme pour le reste.
 */
import { jourDu, ModificationRefusee, remplacerJours, type Contexte } from "../../core/contexte.ts";
import { jourOuRien, presencesHabituelles } from "../../core/horaires.ts";
import { cleMois, type Creneau, type Jour, type Mois } from "../../core/modele.ts";
import type { DateIso, Minutes } from "../../core/types.ts";

const VIDE: Creneau = { arrivee: null, depart: null };
function ecrire(mois: Mois, ctx: Contexte, date: DateIso, f: (l: readonly Creneau[]) => readonly Creneau[]): Mois {
  const note = jourDu(mois, date);
  if (note?.sansAccueil) throw new ModificationRefusee("jour-sans-accueil");
  // Sinon la réunion ferait passer l'oubli pour une journée complète.
  if (!note && date.startsWith(cleMois(mois.annee, mois.mois)) && presencesHabituelles(date, ctx.enfants).length) throw new ModificationRefusee("jour-a-noter");
  const j: Jour = note ?? { date, sansAccueil: null, confirme: false, presences: [], reunions: [] };
  const apres = remplacerJours(mois, ctx, new Map([[date, jourOuRien({ ...j, reunions: f(j.reunions) }, ctx.enfants)]]));
  return apres === mois ? mois : { ...apres, presencesValidees: mois.presencesValidees, semainesRelues: mois.semainesRelues };
}
const place = (l: readonly Creneau[], rang: number): void => { if (!l[rang]) throw new ModificationRefusee("introuvable"); };

export const ajouterReunion = (mois: Mois, ctx: Contexte, date: DateIso, creneau: Creneau = VIDE): Mois => ecrire(mois, ctx, date, (l) => [...l, creneau]);
export const changerReunion = (mois: Mois, ctx: Contexte, date: DateIso, rang: number, champ: keyof Creneau, heure: Minutes | null): Mois =>
  ecrire(mois, ctx, date, (l) => { place(l, rang); return l.map((c, i) => (i === rang ? { ...c, [champ]: heure } : c)); });
export const retirerReunion = (mois: Mois, ctx: Contexte, date: DateIso, rang: number): Mois => ecrire(mois, ctx, date, (l) => { place(l, rang); return l.filter((_, i) => i !== rang); });
