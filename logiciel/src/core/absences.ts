/** Absences de l'assistante maternelle, et périodes d'absence d'un enfant ou d'accueil relais. */
import { anneeDe, dateDe, datesEntre, estWeekend, ferieLe, moisDe } from "./calendrier.ts";
import { estDeclaree, identique, jourDu, moisVide, remplacerJours, verrou, vivants, type Contexte } from "./contexte.ts";
import { absenceLe, estHabituelle, weekendAttendu, jourOuRien, jourSansAccueil, presencesHabituelles } from "./horaires.ts";
import { preremplir } from "./mois.ts";
import type { AbsencePrevue, Creneau, Jour, Mois, MotifEnfant, MotifSansAccueil, Presence } from "./modele.ts";
import type { DateIso, Id } from "./types.ts";

export type RefusPeriode = "dates-inversees" | "aucun-jour-ouvre" | "deja-absente" | "horaire-invalide" | "prenom-manquant" | "periode-trop-longue" | "aucun-jour-concerne" | "deja-note";
export type Refus = { readonly etat: "refuse"; readonly raison: RefusPeriode } | { readonly etat: "refuse"; readonly raison: "verrouille"; readonly date: DateIso; readonly verrou: "annee-declaree" | "mois-cloture" };
const refus = (raison: RefusPeriode): Refus => ({ etat: "refuse", raison });

const moisDeLaDate = (mois: readonly Mois[], date: DateIso): Mois | null => vivants(mois).find((m) => m.annee === anneeDe(date) && m.mois === moisDe(date)) ?? null;
function verrouLe(mois: readonly Mois[], ctx: Contexte, date: DateIso): "annee-declaree" | "mois-cloture" | null {
  const m = moisDeLaDate(mois, date);
  return m ? verrou(m, ctx.annees) : estDeclaree(ctx.annees, anneeDe(date)) ? "annee-declaree" : null;
}
/**
 * Jours où une absence compte : du lundi au vendredi hors fériés, et le week-end seulement s'il est travaillé : un enfant y est attendu,
 * une présence y est notée, ou il fait déjà partie d'une absence. Une réunion un samedi n'en fait pas un jour d'accueil.
 */
export const joursDAccueil = (mois: readonly Mois[], ctx: Contexte, du: DateIso, au: DateIso): DateIso[] => datesEntre(du, au).filter((d) => {
  if (ferieLe(d) !== null) return false;
  if (!estWeekend(d) || weekendAttendu(d, ctx.enfants)) return true;
  const m = moisDeLaDate(mois, d), j = m && jourDu(m, d);
  return j !== null && (j.presences.length > 0 || (j.sansAccueil !== null && absenceLe(ctx.absences, d) !== null));
});
/** Jours fériés de la période où quelqu'un est noté présent : une absence n'y touche pas, ils comptent toujours. `enfant` : seulement ceux où il est là. */
export const feriesTravailles = (mois: readonly Mois[], du: DateIso, au: DateIso, enfant: Id | null = null): DateIso[] =>
  vivants(mois).flatMap((m) => m.jours.filter((j) => j.date >= du && j.date <= au && j.sansAccueil === null && ferieLe(j.date) !== null && j.presences.some((p) => !p.absent && (enfant === null || (p.qui.type === "enfant" && p.qui.enfant === enfant)))).map((j) => j.date)).sort();
/** Motif si la journée est sans accueil : lu dans le mois s'il est rempli, sinon dans les absences prévues. */
function motifLe(mois: readonly Mois[], absences: readonly AbsencePrevue[], date: DateIso): MotifSansAccueil | null {
  const m = moisDeLaDate(mois, date);
  return m?.jours.length ? jourDu(m, date)?.sansAccueil ?? null : absenceLe(absences, date)?.motif ?? null;
}
/** Applique `f` à chaque date ; undefined laisse le jour tel quel. Rend seulement les mois changés. */
function changerMois(mois: readonly Mois[], ctx: Contexte, dates: readonly DateIso[], f: (m: Mois, date: DateIso) => Jour | null | undefined): Mois[] {
  return vivants(mois).flatMap((m) => {
    const nouveaux = new Map<DateIso, Jour | null>();
    for (const d of dates) if (anneeDe(d) === m.annee && moisDe(d) === m.mois) { const j = f(m, d); if (j !== undefined) nouveaux.set(d, j); }
    if (!nouveaux.size) return [];
    const change = remplacerJours(m, ctx, nouveaux);
    return change === m ? [] : [change];
  });
}
/** Les mois, avec ceux de la période encore vides préremplis : une période posée à l'avance n'est jamais oubliée. */
function preparer(mois: readonly Mois[], ctx: Contexte, dates: readonly DateIso[]): Mois[] {
  const l = vivants(mois);
  for (const d of dates) if (!moisDeLaDate(l, d)) l.push(moisVide(anneeDe(d), moisDe(d), ctx.maintenant));
  return l.map((m) => (dates.some((d) => anneeDe(d) === m.annee && moisDe(d) === m.mois) ? preremplir(m, ctx) : m));
}
function periode(mois: readonly Mois[], ctx: Contexte, du: DateIso, au: DateIso): { readonly etat: "ok"; readonly dates: DateIso[] } | Refus {
  if (au < du) return refus("dates-inversees");
  const dates = joursDAccueil(mois, ctx, du, au); if (!dates.length) return refus("aucun-jour-ouvre");
  for (const date of dates) { const v = verrouLe(mois, ctx, date); if (v) return { etat: "refuse", raison: "verrouille", date, verrou: v }; }
  return { etat: "ok", dates };
}

/**
 * Enregistre une absence. Les mois déjà remplis changent tout de suite, les autres au moment du préremplissage.
 * À écrire ensemble : l'absence et les mois rendus. `dates` : jours de la période où l'absence compte (`joursDAccueil`).
 * `saisiesEffacees` : jours modifiés à la main ou confirmés dont les présences seraient perdues. S'il y en a, demander avant d'écrire.
 */
export function poserAbsence(mois: readonly Mois[], ctx: Contexte, a: AbsencePrevue): { readonly etat: "posee"; readonly absence: AbsencePrevue; readonly mois: readonly Mois[]; readonly dates: readonly DateIso[]; readonly saisiesEffacees: readonly DateIso[] } | Refus {
  const p = periode(mois, ctx, a.du, a.au); if (p.etat === "refuse") return p;
  if (p.dates.some((d) => motifLe(mois, ctx.absences, d) !== null)) return refus("deja-absente");
  const change = changerMois(mois, ctx, p.dates, (m, d) => (m.jours.length ? jourSansAccueil(d, a.motif) : undefined));
  const saisiesEffacees = p.dates.filter((d) => { const m = moisDeLaDate(mois, d), j = m && jourDu(m, d); return j && (j.confirme || j.reunions.length > 0 || !identique(j.presences, presencesHabituelles(d, ctx.enfants))); });
  return { etat: "posee", absence: { ...a, modifieLe: ctx.maintenant }, mois: change, dates: p.dates, saisiesEffacees };
}

/**
 * Rétablit l'accueil à ces dates : horaires habituels, périodes prévues raccourcies ou coupées en deux.
 * Rend les absences et les mois à écrire ensemble ; une absence vidée est rendue supprimée. `gardees` : dates verrouillées, inchangées.
 */
export function retirerAbsences(mois: readonly Mois[], ctx: Contexte, dates: readonly DateIso[], nouvelId: () => Id): { readonly absences: readonly AbsencePrevue[]; readonly mois: readonly Mois[]; readonly gardees: readonly DateIso[] } {
  const libres = dates.filter((d) => verrouLe(mois, ctx, d) === null), ote = new Set(libres);
  const absences = vivants(ctx.absences).flatMap((a): AbsencePrevue[] => {
    const l = joursDAccueil(mois, ctx, a.du, a.au); if (!l.some((d) => ote.has(d))) return [];
    const morceaux: { du: DateIso; au: DateIso }[] = []; let suite = false;
    for (const d of l) {
      if (ote.has(d)) { suite = false; continue; }
      const dernier = morceaux[morceaux.length - 1];
      if (suite && dernier) dernier.au = d; else morceaux.push({ du: d, au: d });
      suite = true;
    }
    if (!morceaux.length) return [{ ...a, modifieLe: ctx.maintenant, supprimeLe: ctx.maintenant }];
    return morceaux.map((x, i) => ({ ...a, ...x, id: i ? nouvelId() : a.id, modifieLe: ctx.maintenant }));
  });
  const change = changerMois(mois, ctx, libres, (m, d) => (jourDu(m, d)?.sansAccueil ? jourOuRien({ date: d, sansAccueil: null, confirme: false, presences: presencesHabituelles(d, ctx.enfants), reunions: [] }, ctx.enfants) : undefined));
  return { absences, mois: change, gardees: dates.filter((d) => !ote.has(d)) };
}

/** Suite de jours de travail de même motif, relue dans les jours : la liste dit toujours la même chose que les mois. */
export interface AbsenceRelue { readonly motif: MotifSansAccueil; readonly du: DateIso; readonly au: DateIso; readonly dates: readonly DateIso[]; /** Aucun de ces jours ne peut plus changer. */ readonly verrouillee: boolean }
/** De la plus récente à la plus ancienne. */
export function absencesDeLAnnee(mois: readonly Mois[], ctx: Contexte, annee: number): AbsenceRelue[] {
  const suites: { motif: MotifSansAccueil; dates: DateIso[] }[] = []; let suite = false;
  for (const d of joursDAccueil(mois, ctx, dateDe(annee, 1, 1), dateDe(annee, 12, 31))) {
    const motif = motifLe(mois, ctx.absences, d), derniere = suites[suites.length - 1];
    if (motif !== null) { if (suite && derniere?.motif === motif) derniere.dates.push(d); else suites.push({ motif, dates: [d] }); }
    suite = motif !== null;
  }
  return suites.map((s) => ({ ...s, du: s.dates[0] as DateIso, au: s.dates[s.dates.length - 1] as DateIso, verrouillee: s.dates.every((d) => verrouLe(mois, ctx, d) !== null) })).reverse();
}

export type TotauxAbsences = Readonly<Record<MotifSansAccueil, number>>;
/** Jours de travail d'absence par motif, à venir compris. */
export function totauxAbsences(mois: readonly Mois[], ctx: Contexte, annee: number): TotauxAbsences {
  const t = { conges: 0, arret: 0, formation: 0, rtt: 0, autre: 0, inconnu: 0 };
  for (const a of absencesDeLAnnee(mois, ctx, annee)) t[a.motif] += a.dates.length;
  return t;
}

// --- Périodes d'un enfant ou d'un relais
/** Absence d'un enfant : seuls changent les jours où il est noté. */
export function poserAbsenceEnfant(mois: readonly Mois[], ctx: Contexte, x: { readonly enfant: Id; readonly du: DateIso; readonly au: DateIso; readonly motif: MotifEnfant }): { readonly etat: "posee"; readonly mois: readonly Mois[]; readonly jours: number; readonly saisiesEffacees: readonly DateIso[] } | Refus {
  const p = periode(mois, ctx, x.du, x.au); if (p.etat === "refuse") return p;
  const lui = (q: Presence) => q.qui.type === "enfant" && q.qui.enfant === x.enfant, saisiesEffacees: DateIso[] = []; let jours = 0;
  const change = changerMois(preparer(mois, ctx, p.dates), ctx, p.dates, (m, d) => {
    const j = jourDu(m, d), p = j?.presences.find(lui); if (!j || !p) return undefined;
    jours++;
    if (!p.absent && (j.confirme || !estHabituelle(p, d, ctx.enfants))) saisiesEffacees.push(d);
    return { ...j, presences: j.presences.map((q) => (lui(q) ? { qui: q.qui, absent: true, motif: x.motif } : q)) };
  });
  return jours ? { etat: "posee", mois: change, jours, saisiesEffacees } : refus("aucun-jour-concerne");
}

/** Au-delà, il s'agit d'un enfant à ajouter à la liste. */
export const RELAIS_JOURS_MAX = 130;
/** Accueil relais sur une période. `exclus` : jours sans accueil ; `dejaNotes` : jours où ce prénom est déjà noté en relais. Les deux restent tels quels. */
export function poserRelais(mois: readonly Mois[], ctx: Contexte, x: { readonly prenom: string; readonly du: DateIso; readonly au: DateIso; readonly creneau: Creneau }): { readonly etat: "pose"; readonly mois: readonly Mois[]; readonly jours: number; readonly exclus: number; readonly dejaNotes: number } | Refus {
  const p = periode(mois, ctx, x.du, x.au), prenom = x.prenom.trim(); if (p.etat === "refuse") return p;
  if (!prenom) return refus("prenom-manquant");
  if (x.creneau.arrivee === null || x.creneau.depart === null || x.creneau.depart <= x.creneau.arrivee) return refus("horaire-invalide");
  if (p.dates.length > RELAIS_JOURS_MAX) return refus("periode-trop-longue");
  let jours = 0, dejaNotes = 0;
  const change = changerMois(preparer(mois, ctx, p.dates), ctx, p.dates, (m, d) => {
    const j = jourDu(m, d); if (j?.sansAccueil) return undefined;
    if (j?.presences.some((q) => q.qui.type === "relais" && q.qui.prenom.trim().toLowerCase() === prenom.toLowerCase())) { dejaNotes++; return undefined; }
    jours++;
    return { date: d, sansAccueil: null, confirme: j?.confirme ?? false, reunions: j?.reunions ?? [], presences: [...(j?.presences ?? presencesHabituelles(d, ctx.enfants)), { qui: { type: "relais", prenom, ancienId: null }, absent: false, creneaux: [x.creneau] }] };
  });
  return jours ? { etat: "pose", mois: change, jours, exclus: p.dates.length - jours - dejaNotes, dejaNotes } : refus(dejaNotes ? "deja-note" : "aucun-jour-concerne");
}
