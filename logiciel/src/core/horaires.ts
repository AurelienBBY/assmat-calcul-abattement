import { ajouterJours, datesDuMois, ferieLe, estWeekend, jourSemaine, lundiDe } from "./calendrier.ts";
import { enfantParId, ModificationRefusee, remplacerJours, verrou, vivants, type Contexte } from "./contexte.ts";
import type { AbsencePrevue, Creneau, Enfant, Jour, Mois, Periode, Presence, QuiEstLa, Semaine } from "./modele.ts";
import type { DateIso, Id } from "./types.ts";

export const estAccueilli = (e: Enfant, date: DateIso): boolean => (e.premierJour === null || e.premierJour <= date) && (e.dernierJour === null || date <= e.dernierJour);

type Horaire = Enfant["horaires"][number];
/** Horaires en vigueur : les plus récents commencés à cette date. null dans `du` = depuis toujours. */
export function horairesEnVigueur(e: Enfant, date: DateIso): Horaire | null {
  let trouve: Horaire | null = null;
  for (const h of e.horaires) if ((h.du === null || h.du <= date) && (trouve === null || (h.du ?? "") >= (trouve.du ?? ""))) trouve = h;
  return trouve;
}

/** Horaire de la semaine type, même un jour férié ; null si l'enfant n'est pas attendu ou si l'horaire est incomplet. */
export function horaireType(e: Enfant, date: DateIso): Creneau | null {
  if (!estAccueilli(e, date)) return null;
  const c = horairesEnVigueur(e, date)?.semaine[jourSemaine(date)] ?? null;
  return c && c.arrivee !== null && c.depart !== null ? { arrivee: c.arrivee, depart: c.depart } : null;
}
/** Horaire habituel : aucun un jour férié. */
export const horaireHabituel = (e: Enfant, date: DateIso): Creneau | null => (ferieLe(date) === null ? horaireType(e, date) : null);

export const creneauVide = (c: Creneau): boolean => c.arrivee === null && c.depart === null;
export const memesCreneaux = (a: readonly Creneau[], b: readonly Creneau[]): boolean => {
  const x = a.filter((c) => !creneauVide(c)), y = b.filter((c) => !creneauVide(c));
  return x.length === y.length && x.every((c, i) => c.arrivee === y[i]?.arrivee && c.depart === y[i]?.depart);
};
const liste = (c: Creneau | null): Creneau[] => (c ? [c] : []);
export function estHabituelle(p: Presence, date: DateIso, enfants: readonly Enfant[]): boolean {
  if (p.absent || p.qui.type !== "enfant") return false;
  const e = enfantParId(enfants, p.qui.enfant);
  return e !== null && memesCreneaux(p.creneaux, liste(horaireHabituel(e, date)));
}

/** Enfants dans l'ordre du dossier, puis relais dans leur ordre d'ajout. */
export function ranger(l: readonly Presence[], enfants: readonly Enfant[]): Presence[] {
  const rang = (q: QuiEstLa) => { if (q.type === "relais") return enfants.length + 1; const i = enfants.findIndex((e) => e.id === q.enfant); return i < 0 ? enfants.length : i; };
  return [...l].sort((a, b) => rang(a.qui) - rang(b.qui));
}
export const presenceDe = (enfant: Id, creneaux: readonly Creneau[]): Presence => ({ qui: { type: "enfant", enfant }, absent: false, creneaux });
/** Présences habituelles d'une date. `memeFerie` : l'accueil a lieu malgré le jour férié. */
export function presencesHabituelles(date: DateIso, enfants: readonly Enfant[], memeFerie = false): Presence[] {
  return vivants(enfants).flatMap((e) => { const c = memeFerie ? horaireType(e, date) : horaireHabituel(e, date); return c ? [presenceDe(e.id, [c])] : []; });
}

/** Samedi ou dimanche où un enfant a un horaire habituel. */
export const weekendAttendu = (date: DateIso, enfants: readonly Enfant[]): boolean => estWeekend(date) && vivants(enfants).some((e) => horaireHabituel(e, date) !== null);
/** Jour de travail : du lundi au vendredi, et le week-end seulement si un enfant y est attendu. Jamais un jour férié. */
export const estTravaille = (date: DateIso, enfants: readonly Enfant[]): boolean => (estWeekend(date) ? weekendAttendu(date, enfants) : ferieLe(date) === null);

/** Absence prévue ce jour-là ; si deux se recouvrent, la dernière commencée. */
export const absenceLe = (absences: readonly AbsencePrevue[], date: DateIso): AbsencePrevue | null =>
  vivants(absences).filter((a) => a.du <= date && date <= a.au).sort((a, b) => (a.du < b.du ? 1 : -1))[0] ?? null;
export const jourSansAccueil = (date: DateIso, motif: NonNullable<Jour["sansAccueil"]>): Jour => ({ date, sansAccueil: motif, confirme: false, presences: [], reunions: [] });
/**
 * Un jour sans personne n'est gardé que si un enfant était attendu : c'est alors un fait noté (« personne ce jour-là »),
 * à ne pas confondre avec un oubli.
 */
export const jourOuRien = (j: Jour, enfants: readonly Enfant[]): Jour | null => (j.sansAccueil !== null || j.presences.length || j.reunions.length || presencesHabituelles(j.date, enfants).length ? j : null);

// --- Changer les horaires ou les dates d'un enfant

export type DefautSemaine = { readonly jour: number; readonly defaut: "incomplet" | "depart-avant-arrivee" } | { readonly jour: null; readonly defaut: "aucun-jour" };
/** À vérifier avant d'enregistrer une semaine type. `jour` : 0 = lundi. */
export function controlerSemaine(s: Semaine): DefautSemaine[] {
  if (s.every((c) => c === null || creneauVide(c))) return [{ jour: null, defaut: "aucun-jour" }];
  return s.flatMap((c, jour): DefautSemaine[] => {
    if (c === null || creneauVide(c)) return [];
    if (c.arrivee === null || c.depart === null) return [{ jour, defaut: "incomplet" }];
    return c.depart <= c.arrivee ? [{ jour, defaut: "depart-avant-arrivee" }] : [];
  });
}

/** Nouveaux horaires « à partir du ». Si l'enfant n'en avait aucun, ils valent depuis toujours et `du` est facultatif. */
export function changerHoraires(e: Enfant, du: DateIso | null, semaine: Semaine, maintenant: string): Enfant {
  const premiers = e.horaires.every((h) => h.semaine.every((c) => c === null || creneauVide(c)));
  if (premiers) return { ...e, horaires: [{ du: null, semaine }], modifieLe: maintenant };
  if (du === null) throw new ModificationRefusee("date-manquante");
  return { ...e, horaires: [...e.horaires.filter((h) => h.du !== du), { du, semaine }].sort((a, b) => ((a.du ?? "") < (b.du ?? "") ? -1 : 1)), modifieLe: maintenant };
}
export function changerDates(e: Enfant, premierJour: DateIso | null, dernierJour: DateIso | null, maintenant: string): Enfant {
  if (premierJour !== null && dernierJour !== null && dernierJour < premierJour) throw new ModificationRefusee("dates-inversees");
  return { ...e, premierJour, dernierJour, modifieLe: maintenant };
}

// --- Partir puis revenir. L'interruption s'écrit comme des horaires vides entre le départ et le retour : personne n'est attendu.
export const SANS_HORAIRES: Semaine = [null, null, null, null, null, null, null];
const semaineVide = (s: Semaine): boolean => s.every((c) => c === null || creneauVide(c));
const parDate = (l: readonly Horaire[]): Horaire[] => [...l].sort((a, b) => ((a.du ?? "") < (b.du ?? "") ? -1 : 1));
/** L'enfant est parti (`dernierJour`) et revient à cette date, avec ces horaires. Les changements qui étaient prévus entre-temps sont oubliés. */
export function reprendreAccueil(e: Enfant, retour: DateIso, semaine: Semaine, maintenant: string): Enfant {
  const dernier = e.dernierJour; if (dernier === null) throw new ModificationRefusee("date-manquante");
  if (retour <= dernier) throw new ModificationRefusee("dates-inversees");
  const lendemain = ajouterJours(dernier, 1), gardes = e.horaires.filter((h) => h.du === null || h.du <= dernier || h.du > retour);
  return { ...e, dernierJour: null, horaires: parDate([...gardes, ...(lendemain < retour ? [{ du: lendemain, semaine: SANS_HORAIRES }] : []), { du: retour, semaine }]), modifieLe: maintenant };
}
/** Périodes sans accueil entre un départ et un retour. */
export function interruptions(e: Enfant): Periode[] {
  const l = parDate(e.horaires);
  return l.flatMap((h, i): Periode[] => { const suite = l[i + 1]?.du; return i > 0 && h.du !== null && suite && semaineVide(h.semaine) ? [{ du: h.du, au: ajouterJours(suite, -1) }] : []; });
}
/** Retire un changement d'horaires : ceux d'avant continuent. Pour un retour après une interruption, le départ est rétabli. */
export function retirerHoraires(e: Enfant, du: DateIso, maintenant: string): Enfant {
  const coupure = interruptions(e).find((x) => x.au !== null && ajouterJours(x.au, 1) === du);
  if (!coupure) return { ...e, horaires: e.horaires.filter((h) => h.du !== du), modifieLe: maintenant };
  return { ...e, dernierJour: ajouterJours(coupure.du, -1), horaires: e.horaires.filter((h) => h.du !== du && h.du !== coupure.du), modifieLe: maintenant };
}

/**
 * Reporte un changement d'enfant sur les mois déjà remplis. `ctx.enfants` contient l'enfant APRÈS le changement.
 * Seuls bougent les jours encore habituels et pas confirmés des mois ouverts. Rend uniquement les mois changés.
 * Nouvel enfant : `avant` = le même, sans horaires.
 */
export function reporterEnfant(mois: readonly Mois[], ctx: Contexte, avant: Enfant): Mois[] {
  const apres = enfantParId(ctx.enfants, avant.id); if (!apres) throw new ModificationRefusee("introuvable");
  if (apres.supprimeLe !== null) return []; // ses présences restent
  return vivants(mois).flatMap((m) => {
    if (verrou(m, ctx.annees) || !m.jours.length) return []; // un mois vide sera prérempli avec les nouveaux horaires
    const jours = new Map(m.jours.map((j) => [j.date, j])), nouveaux = new Map<DateIso, Jour | null>();
    for (const date of datesDuMois(m.annee, m.mois)) {
      const vieux = liste(horaireHabituel(avant, date)), neufs = liste(horaireHabituel(apres, date)), jour = jours.get(date);
      if (jour?.sansAccueil || jour?.confirme || memesCreneaux(vieux, neufs)) continue;
      const notee = jour?.presences.find((p) => p.qui.type === "enfant" && p.qui.enfant === avant.id), autres = jour?.presences.filter((p) => p !== notee) ?? [];
      if (notee ? notee.absent || !memesCreneaux(notee.creneaux, vieux) : vieux.length > 0) continue; // noté à la main, ou retiré ce jour-là
      const absence = jour ? null : absenceLe(ctx.absences, date);
      nouveaux.set(date, absence ? jourSansAccueil(date, absence.motif)
        : jourOuRien({ date, sansAccueil: null, confirme: false, reunions: jour?.reunions ?? [], presences: neufs.length ? (notee ? (jour?.presences ?? []).map((p) => (p === notee ? presenceDe(avant.id, neufs) : p)) : ranger([...autres, presenceDe(avant.id, neufs)], ctx.enfants)) : autres }, ctx.enfants));
    }
    const change = remplacerJours(m, ctx, nouveaux);
    return change === m ? [] : [change];
  });
}

/** Refusé si l'enfant a des présences, même passées : indiquer plutôt son dernier jour (`changerDates`). */
export function supprimerEnfant(e: Enfant, mois: readonly Mois[], maintenant: string): Enfant {
  if (vivants(mois).some((m) => m.jours.some((j) => j.presences.some((p) => p.qui.type === "enfant" && p.qui.enfant === e.id)))) throw new ModificationRefusee("enfant-avec-presences");
  return { ...e, modifieLe: maintenant, supprimeLe: maintenant };
}

/**
 * Enfant ajouté par erreur : les mois sans lui, si toutes ses présences sont des jours préremplis que personne n'a relus ni changés.
 * null dès qu'une seule est un fait noté, ou dans un mois validé, clôturé ou déclaré. Un jour où il était seul redevient « rien noté ».
 */
export function retirerPreremplies(e: Enfant, mois: readonly Mois[], ctx: Contexte): Mois[] | null {
  const change: Mois[] = [], lui = (p: Presence): boolean => p.qui.type === "enfant" && p.qui.enfant === e.id;
  for (const m of vivants(mois)) {
    const nouveaux = new Map<DateIso, Jour | null>();
    for (const j of m.jours) {
      const p = j.presences.find(lui); if (!p) continue;
      if (verrou(m, ctx.annees) || m.presencesValidees || j.confirme || m.semainesRelues.includes(lundiDe(j.date)) || !estHabituelle(p, j.date, ctx.enfants)) return null;
      const presences = j.presences.filter((q) => !lui(q)); nouveaux.set(j.date, presences.length || j.reunions.length ? { ...j, presences } : null);
    }
    if (nouveaux.size) change.push(remplacerJours(m, ctx, nouveaux));
  }
  return change;
}

/** Mois verrouillés où l'enfant est noté présent après cette date : choisir un dernier jour plus tardif, ou rouvrir. */
export const moisVerrouillesApres = (mois: readonly Mois[], ctx: Contexte, enfant: Id, dernierJour: DateIso): Mois[] =>
  vivants(mois).filter((m) => verrou(m, ctx.annees) !== null && m.jours.some((j) => j.date > dernierJour && j.presences.some((p) => !p.absent && p.qui.type === "enfant" && p.qui.enfant === enfant)));
