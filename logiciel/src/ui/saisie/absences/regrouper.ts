/** Absences d'une année telles qu'on les a posées : une période interrompue, ou à cheval sur deux années, tient en une ligne. */
import { absencesDeLAnnee, joursDAccueil, type AbsenceRelue } from "../../../core/absences.ts";
import { anneeDe } from "../../../core/calendrier.ts";
import { vivants, type Contexte } from "../../../core/contexte.ts";
import type { Mois } from "../../../core/modele.ts";
import type { DateIso } from "../../../core/types.ts";

export interface LigneAbsence extends AbsenceRelue {
  /** Des jours de la période ne sont pas en absence : « 8 jours entre le… et le… ». */
  readonly interrompue: boolean;
  /** Dates à rendre à `retirerAbsences` : toute la période posée, sauf les jours notés depuis avec un autre motif. */
  readonly aRetirer: readonly DateIso[];
}

export function regrouper(mois: readonly Mois[], ctx: Contexte, annee: number): LigneAbsence[] {
  const connues = new Map<number, AbsenceRelue[]>(), de = (a: number): AbsenceRelue[] => { const l = connues.get(a) ?? absencesDeLAnnee(mois, ctx, a); connues.set(a, l); return l; };
  const prises = new Set<AbsenceRelue>(), lignes: LigneAbsence[] = [];
  for (const p of vivants(ctx.absences)) {
    if (anneeDe(p.du) > annee || anneeDe(p.au) < annee) continue;
    const annees = Array.from({ length: anneeDe(p.au) - anneeDe(p.du) + 1 }, (_, i) => anneeDe(p.du) + i), dedans = annees.flatMap(de).filter((r) => p.du <= r.au && r.du <= p.au);
    const morceaux = dedans.filter((r) => r.motif === p.motif && p.du <= r.du && r.au <= p.au && !prises.has(r)).sort((a, b) => (a.du < b.du ? -1 : 1)), premier = morceaux[0], dernier = morceaux[morceaux.length - 1];
    if (!premier || !dernier || morceaux.length < 2 || !morceaux.some((r) => de(annee).includes(r))) continue;
    for (const r of morceaux) prises.add(r);
    const dates = morceaux.flatMap((r) => r.dates), autres = new Set(dedans.filter((r) => !morceaux.includes(r)).flatMap((r) => r.dates));
    lignes.push({ motif: p.motif, du: premier.du, au: dernier.au, dates, verrouillee: morceaux.every((r) => r.verrouillee), interrompue: joursDAccueil(mois, ctx, premier.du, dernier.au).length > dates.length, aRetirer: joursDAccueil(mois, ctx, p.du, p.au).filter((d) => !autres.has(d)) });
  }
  return [...lignes, ...de(annee).filter((r) => !prises.has(r)).map((r) => ({ ...r, interrompue: false, aRetirer: r.dates }))].sort((a, b) => (a.du < b.du ? 1 : -1));
}
