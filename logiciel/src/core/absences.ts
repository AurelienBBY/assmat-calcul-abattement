/** Absences de l'assistante maternelle, et périodes d'absence d'un enfant ou d'accueil relais. */
import { anneeDe, dateDe, joursOuvres, moisDe } from "./calendrier.ts";
import { enfantParId, estDeclaree, jourDu, reglagesAnnee, remplacerJours, verrou, vivants, type Contexte } from "./contexte.ts";
import { absenceLe, jourSansAccueil, presencesHabituelles } from "./horaires.ts";
import { rttUtilisable } from "./rtt.ts";
import type { AbsencePrevue, Annee, Creneau, Jour, Mois, MotifEnfant, MotifSansAccueil } from "./modele.ts";
import type { DateIso, Id } from "./types.ts";

export type RefusPeriode = "dates-inversees" | "aucun-jour-ouvre" | "deja-absente" | "rtt-indisponible" | "horaire-invalide" | "prenom-manquant" | "periode-trop-longue" | "aucun-jour-concerne";
export type Refus = { readonly etat: "refuse"; readonly raison: RefusPeriode } | { readonly etat: "refuse"; readonly raison: "verrouille"; readonly date: DateIso; readonly verrou: "annee-declaree" | "mois-cloture" };
const refus = (raison: RefusPeriode): Refus => ({ etat: "refuse", raison });

const moisDeLaDate = (mois: readonly Mois[], date: DateIso): Mois | null => vivants(mois).find((m) => m.annee === anneeDe(date) && m.mois === moisDe(date)) ?? null;
function verrouLe(mois: readonly Mois[], ctx: Contexte, date: DateIso): "annee-declaree" | "mois-cloture" | null {
  const m = moisDeLaDate(mois, date);
  return m ? verrou(m, ctx.annees) : estDeclaree(ctx.annees, anneeDe(date)) ? "annee-declaree" : null;
}
/** Motif si la journée est sans accueil : lu dans le mois s'il est rempli, sinon dans les absences prévues. */
function motifLe(mois: readonly Mois[], absences: readonly AbsencePrevue[], date: DateIso): MotifSansAccueil | null {
  const m = moisDeLaDate(mois, date);
  return m?.jours.length ? jourDu(m, date)?.sansAccueil ?? null : absenceLe(absences, date)?.motif ?? null;
}
/** Applique `f` à chaque date, mois rempli par mois rempli. Rend seulement les mois changés. */
function changerMois(mois: readonly Mois[], ctx: Contexte, dates: readonly DateIso[], f: (m: Mois, date: DateIso) => Jour | null | undefined): Mois[] {
  return vivants(mois).flatMap((m) => {
    if (!m.jours.length) return [];
    const nouveaux = new Map<DateIso, Jour | null>();
    for (const d of dates) if (anneeDe(d) === m.annee && moisDe(d) === m.mois) { const j = f(m, d); if (j !== undefined) nouveaux.set(d, j); }
    if (!nouveaux.size) return [];
    const change = remplacerJours(m, ctx, nouveaux);
    return change === m ? [] : [change];
  });
}
function periode(mois: readonly Mois[], ctx: Contexte, du: DateIso, au: DateIso): { readonly etat: "ok"; readonly dates: DateIso[] } | Refus {
  if (au < du) return refus("dates-inversees");
  const dates = joursOuvres(du, au); if (!dates.length) return refus("aucun-jour-ouvre");
  for (const date of dates) { const v = verrouLe(mois, ctx, date); if (v) return { etat: "refuse", raison: "verrouille", date, verrou: v }; }
  return { etat: "ok", dates };
}

/**
 * Enregistre une absence. Les mois déjà remplis changent tout de suite, les autres au moment du préremplissage.
 * À écrire ensemble : l'absence et les mois rendus. `dates` : jours ouvrés de la période.
 */
export function poserAbsence(mois: readonly Mois[], ctx: Contexte, a: AbsencePrevue): { readonly etat: "posee"; readonly absence: AbsencePrevue; readonly mois: readonly Mois[]; readonly dates: readonly DateIso[] } | Refus {
  const p = periode(mois, ctx, a.du, a.au); if (p.etat === "refuse") return p;
  if (p.dates.some((d) => motifLe(mois, ctx.absences, d) !== null)) return refus("deja-absente");
  if (a.motif === "rtt" && !p.dates.every((d) => rttUtilisable(reglagesAnnee(ctx.annees, anneeDe(d), ctx.maintenant), d))) return refus("rtt-indisponible");
  // Un jour où personne n'était attendu reste vide.
  const change = changerMois(mois, ctx, p.dates, (m, d) => (jourDu(m, d) || presencesHabituelles(d, ctx.enfants).length ? jourSansAccueil(d, a.motif) : undefined));
  return { etat: "posee", absence: { ...a, modifieLe: ctx.maintenant }, mois: change, dates: p.dates };
}

/**
 * Rétablit l'accueil à ces dates : horaires habituels, périodes prévues raccourcies ou coupées en deux.
 * Rend les absences et les mois à écrire ensemble ; une absence vidée est rendue supprimée. `gardees` : dates verrouillées, inchangées.
 */
export function retirerAbsences(mois: readonly Mois[], ctx: Contexte, dates: readonly DateIso[], nouvelId: () => Id): { readonly absences: readonly AbsencePrevue[]; readonly mois: readonly Mois[]; readonly gardees: readonly DateIso[] } {
  const libres = dates.filter((d) => verrouLe(mois, ctx, d) === null), ote = new Set(libres);
  const absences = vivants(ctx.absences).flatMap((a): AbsencePrevue[] => {
    const l = joursOuvres(a.du, a.au); if (!l.some((d) => ote.has(d))) return [];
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
  const change = changerMois(mois, ctx, libres, (m, d) => (jourDu(m, d)?.sansAccueil ? { date: d, sansAccueil: null, presences: presencesHabituelles(d, ctx.enfants), reunions: [] } : undefined));
  return { absences, mois: change, gardees: dates.filter((d) => !ote.has(d)) };
}

/** Suite de jours ouvrés de même motif, relue dans les jours : la liste dit toujours la même chose que les mois. */
export interface AbsenceRelue { readonly motif: MotifSansAccueil; readonly du: DateIso; readonly au: DateIso; readonly dates: readonly DateIso[]; /** Aucun de ces jours ne peut plus changer. */ readonly verrouillee: boolean }
/** De la plus récente à la plus ancienne. */
export function absencesDeLAnnee(mois: readonly Mois[], ctx: Contexte, annee: number): AbsenceRelue[] {
  const suites: { motif: MotifSansAccueil; dates: DateIso[] }[] = []; let suite = false;
  for (const d of joursOuvres(dateDe(annee, 1, 1), dateDe(annee, 12, 31))) {
    const motif = motifLe(mois, ctx.absences, d), derniere = suites[suites.length - 1];
    if (motif !== null) { if (suite && derniere?.motif === motif) derniere.dates.push(d); else suites.push({ motif, dates: [d] }); }
    suite = motif !== null;
  }
  return suites.map((s) => ({ ...s, du: s.dates[0] as DateIso, au: s.dates[s.dates.length - 1] as DateIso, verrouillee: s.dates.every((d) => verrouLe(mois, ctx, d) !== null) })).reverse();
}

export type TotauxAbsences = Readonly<Record<MotifSansAccueil, number>>;
/** Jours ouvrés d'absence par motif, à venir compris. */
export function totauxAbsences(mois: readonly Mois[], ctx: Contexte, annee: number): TotauxAbsences {
  const t = { conges: 0, arret: 0, formation: 0, rtt: 0, autre: 0, inconnu: 0 };
  for (const a of absencesDeLAnnee(mois, ctx, annee)) t[a.motif] += a.dates.length;
  return t;
}
/** null : pas de RTT cette année. `restants` : null si le nombre de jours n'est pas réglé, négatif si trop ont été posés. */
export function bilanRtt(mois: readonly Mois[], ctx: Contexte, annee: number): { readonly droit: NonNullable<Annee["rtt"]>; readonly poses: number; readonly restants: number | null } | null {
  const droit = reglagesAnnee(ctx.annees, annee, ctx.maintenant).rtt; if (!droit) return null;
  const poses = totauxAbsences(mois, ctx, annee).rtt;
  return { droit, poses, restants: droit.jours === null ? null : droit.jours - poses };
}

// --- Périodes d'un enfant ou d'un relais
/** Absence d'un enfant : seuls changent les jours où il est noté. Aucun effet sur un mois pas encore rempli. */
export function poserAbsenceEnfant(mois: readonly Mois[], ctx: Contexte, x: { readonly enfant: Id; readonly du: DateIso; readonly au: DateIso; readonly motif: MotifEnfant }): { readonly etat: "posee"; readonly mois: readonly Mois[]; readonly jours: number } | Refus {
  const p = periode(mois, ctx, x.du, x.au); if (p.etat === "refuse") return p;
  if (!enfantParId(ctx.enfants, x.enfant)) return refus("aucun-jour-concerne");
  let jours = 0;
  const change = changerMois(mois, ctx, p.dates, (m, d) => {
    const j = jourDu(m, d); if (!j?.presences.some((q) => q.qui.type === "enfant" && q.qui.enfant === x.enfant)) return undefined;
    jours++;
    return { ...j, presences: j.presences.map((q) => (q.qui.type === "enfant" && q.qui.enfant === x.enfant ? { qui: q.qui, absent: true, motif: x.motif } : q)) };
  });
  return jours ? { etat: "posee", mois: change, jours } : refus("aucun-jour-concerne");
}

/** Au-delà, il s'agit d'un enfant à ajouter à la liste. */
export const RELAIS_JOURS_MAX = 130;
/** Accueil relais sur une période. `exclus` : jours sans accueil, laissés tels quels. `aPreremplir` : jours d'un mois encore vide, à préremplir avant de recommencer. */
export function poserRelais(mois: readonly Mois[], ctx: Contexte, x: { readonly prenom: string; readonly du: DateIso; readonly au: DateIso; readonly creneau: Creneau }): { readonly etat: "pose"; readonly mois: readonly Mois[]; readonly jours: number; readonly exclus: number; readonly aPreremplir: number } | Refus {
  const p = periode(mois, ctx, x.du, x.au); if (p.etat === "refuse") return p;
  if (x.creneau.arrivee === null || x.creneau.depart === null || x.creneau.depart <= x.creneau.arrivee) return refus("horaire-invalide");
  if (!x.prenom.trim()) return refus("prenom-manquant");
  if (p.dates.length > RELAIS_JOURS_MAX) return refus("periode-trop-longue");
  let jours = 0; const aPreremplir = p.dates.filter((d) => !moisDeLaDate(mois, d)?.jours.length).length;
  const change = changerMois(mois, ctx, p.dates, (m, d) => {
    const j = jourDu(m, d); if (j?.sansAccueil) return undefined;
    jours++;
    return { date: d, sansAccueil: null, reunions: j?.reunions ?? [], presences: [...(j?.presences ?? presencesHabituelles(d, ctx.enfants)), { qui: { type: "relais", prenom: x.prenom.trim(), ancienId: null }, absent: false, creneaux: [x.creneau] }] };
  });
  return jours ? { etat: "pose", mois: change, jours, exclus: p.dates.length - jours - aPreremplir, aPreremplir } : refus("aucun-jour-concerne");
}
