/**
 * Semaines montrées à l'écran : celles à relire, plus les week-ends que `src/core` ne compte pas. Avec le module « week-end », chaque semaine va
 * jusqu'au dimanche, même un mois qui commence un samedi : un accueil exceptionnel peut s'y noter. Sinon, seulement les jours qui portent une réunion.
 */
import { ajouterJours, datesDuMois, estWeekend, lundiDe } from "../../../core/calendrier.ts";
import { jourDu } from "../../../core/contexte.ts";
import type { EtatSemaine } from "../../../core/mois.ts";
import type { DateIso } from "../../../core/types.ts";
import type { MoisOuvert } from "../ouvert.svelte.ts";

/** `sansRelecture` : un week-end sans accueil, seul dans sa semaine. Il ne se relit pas et ne retient pas la validation. */
export interface SemaineAffichee extends EtatSemaine { readonly sansRelecture: boolean }
export function semainesAffichees(o: MoisOuvert): readonly SemaineAffichee[] {
  const { modules } = o.etat, permet = modules.permet("week-end"), aUnHoraire = modules.aUnHoraire, mois = o.mois, comptees = new Map(o.semaines.map((s) => [s.lundi, s])), dates = new Map<DateIso, DateIso[]>();
  for (const d of datesDuMois(o.annee, o.numero)) {
    const lundi = lundiDe(d), j = jourDu(mois, d);
    if (permet || !estWeekend(d) || comptees.get(lundi)?.dates.includes(d) || (j && aUnHoraire(j))) dates.set(lundi, [...(dates.get(lundi) ?? []), d]);
  }
  return [...dates].map(([lundi, l]) => { const s = comptees.get(lundi); return s ? { ...s, dates: l, sansRelecture: false } : { lundi, dates: l, points: [], relue: true, aVenir: ajouterJours(lundi, 6) > o.ctx.aujourdhui, sansRelecture: true }; });
}
