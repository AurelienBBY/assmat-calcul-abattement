import { ajouterJours, bornesMois, datesDuMois, ferieLe, semainesDuMois, type Ferie } from "./calendrier.ts";
import { identique, indemnitesManquent, jourDu, ModificationRefusee, verrou, vivants, type Contexte, type Verrou } from "./contexte.ts";
import { horairesARevoir, type PointHoraire } from "./controles.ts";
import { absenceLe, estHabituelle, estTravaille, horaireHabituel, jourSansAccueil, presencesHabituelles, weekendAttendu } from "./horaires.ts";
import type { AbsencePrevue, Enfant, Jour, Mois, MotifSansAccueil } from "./modele.ts";
import type { Centimes, DateIso } from "./types.ts";

// --- Préremplir
/** Jours de travail où un enfant est attendu ; sans accueil si une absence est prévue. */
export function joursPreremplis(annee: number, mois: number, enfants: readonly Enfant[], absences: readonly AbsencePrevue[]): Jour[] {
  const ouvres = datesDuMois(annee, mois).filter((d) => estTravaille(d, enfants)); if (!ouvres.some((d) => presencesHabituelles(d, enfants).length)) return []; // mois sans personne
  return ouvres.flatMap((date) => {
    const absence = absenceLe(absences, date); if (absence) return [jourSansAccueil(date, absence.motif)]; // compté même si personne n'était attendu
    const presences = presencesHabituelles(date, enfants); if (!presences.length) return [];
    return [{ date, sansAccueil: null, confirme: false, presences, reunions: [] }];
  });
}
/** Ne remplit qu'un mois sans aucun jour : une saisie n'est jamais écrasée. */
export function preremplir(mois: Mois, ctx: Contexte): Mois {
  const v = verrou(mois, ctx.annees); if (v) throw new ModificationRefusee(v);
  if (mois.jours.length) return mois;
  const jours = joursPreremplis(mois.annee, mois.mois, ctx.enfants, ctx.absences);
  return jours.length ? { ...mois, jours, presencesValidees: false, semainesRelues: [], modifieLe: ctx.maintenant } : mois;
}

// --- État d'un jour
export type EtatJour =
  | { readonly etat: "habituel" | "modifie" }
  | { readonly etat: "a-completer"; readonly points: readonly PointHoraire[] }
  | { readonly etat: "sans-accueil"; readonly motif: MotifSansAccueil }
  | { readonly etat: "ferie"; readonly nom: Ferie }
  /** `attendu` : un enfant aurait dû être là. `aVenir` : rien d'anormal pour l'instant. */
  | { readonly etat: "rien-note"; readonly attendu: boolean; readonly aVenir: boolean };

/** Ni enfant ni motif : le jour n'existe que pour une donnée d'un module. */
export const sansPersonne = (j: Jour): boolean => j.sansAccueil === null && !j.presences.length;
export function etatJour(mois: Mois, date: DateIso, ctx: Pick<Contexte, "enfants" | "aujourdhui">): EtatJour {
  const habituelles = presencesHabituelles(date, ctx.enfants), note = jourDu(mois, date);
  // Une réunion seule n'est pas un accueil : pour la déclaration, le jour n'a rien.
  const j = note && (habituelles.length || !sansPersonne(note)) ? note : null;
  if (!j) { const nom = ferieLe(date); return nom ? { etat: "ferie", nom } : { etat: "rien-note", attendu: habituelles.length > 0, aVenir: date > ctx.aujourdhui }; }
  if (j.sansAccueil !== null) return { etat: "sans-accueil", motif: j.sansAccueil };
  const points = horairesARevoir(j);
  if (points.length && date < ctx.aujourdhui) /* même borne que l'en-tête et la liste : la journée en cours n'est pas un oubli */ return { etat: "a-completer", points };
  const manque = habituelles.some((h) => !j.presences.some((p) => identique(p.qui, h.qui)));
  return { etat: manque || !j.presences.every((p) => estHabituelle(p, date, ctx.enfants)) ? "modifie" : "habituel" };
}

// --- Points à compléter
export type Point = PointHoraire | { readonly type: "jour-vide"; readonly date: DateIso };
/** `avant` : seulement les jours strictement avant cette date ; null = tout le mois. Un mois sans aucun jour n'est pas « oublié ». */
export function pointsACompleter(mois: Mois, enfants: readonly Enfant[], avant: DateIso | null): Point[] {
  if (!mois.jours.length) return [];
  return datesDuMois(mois.annee, mois.mois).filter((d) => avant === null || d < avant).flatMap((date): Point[] => {
    const j = jourDu(mois, date);
    return j ? horairesARevoir(j) : presencesHabituelles(date, enfants).length ? [{ type: "jour-vide", date }] : [];
  });
}
export const nombreDeJours = (points: readonly Point[]): number => new Set(points.map((p) => p.date)).size;

type Reperes = Pick<Contexte, "enfants" | "aujourdhui" | "ficheEmployeur">;
/** Jours après `depuis` (aujourd'hui par défaut) où un enfant est encore attendu : présence notée, ou jour habituel dont rien n'est dit. */
export const accueilsRestants = (mois: Mois, ctx: Reperes, depuis: DateIso = ctx.aujourdhui): DateIso[] => datesDuMois(mois.annee, mois.mois).filter((d) => {
  if (d <= depuis) return false;
  const j = jourDu(mois, d); if (!j) return presencesHabituelles(d, ctx.enfants).length > 0;
  return j.sansAccueil === null && j.presences.some((p) => !p.absent);
});
const commencee = (mois: Pick<Mois, "annee" | "mois">, aujourdhui: DateIso): boolean => bornesMois(mois.annee, mois.mois).premier <= aujourdhui;
/** Un mois commencé peut être validé et clôturé dès qu'il ne reste plus d'accueil (congés de fin de mois, par exemple). Mois vide ou accueils restants : à partir de trois jours avant sa fin. */
export const moisEnCours = (mois: Mois, ctx: Reperes): boolean => ajouterJours(ctx.aujourdhui, 3) < bornesMois(mois.annee, mois.mois).dernier && (!mois.jours.length || !commencee(mois, ctx.aujourdhui) || accueilsRestants(mois, ctx).length > 0);
/**
 * À proposer à l'accueil sans attendre la fin du mois : présences à valider, ou mois validé dont le salaire est saisi.
 * Un jour dont rien n'est dit ne compte comme « sans accueil » que si tous les enfants présents ont des horaires habituels :
 * avec un enfant sans horaires réguliers, ou un relais seul, il peut encore se remplir.
 */
export function aFinirEnAvance(mois: Mois, ctx: Reperes): boolean {
  if (mois.cloture || !mois.jours.length || !commencee(mois, ctx.aujourdhui)) return false;
  if (mois.presencesValidees) return salaireSaisi(mois, ctx) && !moisEnCours(mois, ctx);
  if (accueilsRestants(mois, ctx, ajouterJours(ctx.aujourdhui, -1)).length) return false;
  const dates = datesDuMois(mois.annee, mois.mois), restants = dates.filter((d) => d >= ctx.aujourdhui && estTravaille(d, ctx.enfants));
  const presents = vivants(ctx.enfants).filter((e) => restants.some((d) => (e.premierJour === null || e.premierJour <= d) && (e.dernierJour === null || d <= e.dernierJour)));
  const previsibles = presents.length > 0 && presents.every((e) => dates.some((d) => horaireHabituel(e, d) !== null));
  return previsibles || restants.every((d) => jourDu(mois, d) !== null);
}

// --- Relecture, semaine par semaine
/** Semaines à montrer et à relire : samedi et dimanche seulement s'ils sont saisis ou attendus. */
export const semainesTravaillees = (mois: Mois, enfants: readonly Enfant[]): ReturnType<typeof semainesDuMois> => semainesDuMois({ ...mois, jours: mois.jours.filter((j) => !sansPersonne(j)) } /* une réunion seule un samedi n'est pas un accueil à relire */, (d) => weekendAttendu(d, enfants));
export interface EtatSemaine { readonly lundi: DateIso; readonly dates: readonly DateIso[]; readonly relue: boolean; /** Pas encore relisible : elle n'est pas finie et un accueil y reste prévu. */ readonly aVenir: boolean; readonly points: readonly Point[] }
export function etatSemaines(mois: Mois, ctx: Reperes): EtatSemaine[] {
  const restants = new Set(accueilsRestants(mois, ctx)), ouvert = commencee(mois, ctx.aujourdhui), points = pointsACompleter(mois, ctx.enfants, ctx.aujourdhui);
  return semainesTravaillees(mois, ctx.enfants).map((s) => { const siens = points.filter((p) => s.dates.includes(p.date)); return { ...s, points: siens, relue: mois.semainesRelues.includes(s.lundi) && !siens.length, aVenir: (s.dates[s.dates.length - 1] ?? s.lundi) > ctx.aujourdhui && (!ouvert || s.dates.some((d) => restants.has(d))) }; });
}

export type Relecture =
  /** `prochaine` : lundi de la première semaine à relire. Toutes relues et rien à compléter : les présences sont validées. */
  | { readonly etat: "relue"; readonly mois: Mois; readonly prochaine: DateIso | null }
  | { readonly etat: "refuse"; readonly raison: Verrou | "semaine-a-venir" | "semaine-inconnue" | "aucune-saisie" }
  | { readonly etat: "a-completer"; readonly points: readonly Point[] };
export function relireSemaine(mois: Mois, ctx: Contexte, lundi: DateIso): Relecture {
  const v = verrou(mois, ctx.annees); if (v) return { etat: "refuse", raison: v };
  if (!mois.jours.length) return { etat: "refuse", raison: "aucune-saisie" };
  const semaine = etatSemaines(mois, ctx).find((s) => s.lundi === lundi);
  if (!semaine) return { etat: "refuse", raison: "semaine-inconnue" };
  if (semaine.aVenir) return { etat: "refuse", raison: "semaine-a-venir" };
  const tous = pointsACompleter(mois, ctx.enfants, null), points = tous.filter((p) => semaine.dates.includes(p.date));
  if (points.length) return { etat: "a-completer", points };
  if (mois.semainesRelues.includes(lundi)) return { etat: "relue", mois, prochaine: prochaine(mois, ctx) };
  const relu: Mois = { ...mois, semainesRelues: [...mois.semainesRelues, lundi].sort(), modifieLe: ctx.maintenant }, suite = prochaine(relu, ctx);
  return { etat: "relue", mois: suite === null && !tous.length ? { ...relu, presencesValidees: true } : relu, prochaine: suite };
}
const prochaine = (mois: Mois, ctx: Reperes): DateIso | null => semainesTravaillees(mois, ctx.enfants).find((s) => !mois.semainesRelues.includes(s.lundi))?.lundi ?? null;

// --- Valider, saisir le salaire, clôturer, rouvrir
export type Manque =
  | { readonly type: Verrou | "mois-en-cours" | "aucune-saisie" | "presences-a-valider" | "net-imposable" | "indemnites" }
  | { readonly type: "a-completer"; readonly points: readonly Point[] };

function manquePresences(mois: Mois, ctx: Pick<Contexte, "enfants" | "aujourdhui">): Manque[] {
  if (moisEnCours(mois, ctx)) return [{ type: "mois-en-cours" }];
  // Un mois sans aucun enfant attendu peut rester vide : sinon l'année ne serait jamais complète.
  if (!mois.jours.length && joursPreremplis(mois.annee, mois.mois, ctx.enfants, []).length) return [{ type: "aucune-saisie" }];
  const points = pointsACompleter(mois, ctx.enfants, null);
  return points.length ? [{ type: "a-completer", points }] : [];
}
/** Vide : le mois peut être clôturé. */
export function manquePourCloturer(mois: Mois, ctx: Pick<Contexte, "enfants" | "aujourdhui" | "annees" | "ficheEmployeur">): Manque[] {
  const v = verrou(mois, ctx.annees); if (v) return [{ type: v }];
  const l = manquePresences(mois, ctx);
  if (!l.length && !mois.presencesValidees) l.push({ type: "presences-a-valider" });
  if (mois.netImposable === null) l.push({ type: "net-imposable" });
  if (indemnitesManquent(mois, ctx)) l.push({ type: "indemnites" });
  return l;
}

export type Resultat<Ok extends string> = { readonly etat: Ok; readonly mois: Mois } | { readonly etat: "refuse"; readonly manque: readonly Manque[] };
/** Validation en une fois, depuis le tableau : toutes les semaines comptent alors comme relues. */
export function validerPresences(mois: Mois, ctx: Contexte): Resultat<"validees"> {
  const v = verrou(mois, ctx.annees), manque: Manque[] = v ? [{ type: v }] : manquePresences(mois, ctx);
  return manque.length ? { etat: "refuse", manque } : { etat: "validees", mois: { ...mois, presencesValidees: true, semainesRelues: semainesTravaillees(mois, ctx.enfants).map((s) => s.lundi), modifieLe: ctx.maintenant } };
}
/** null = pas encore saisi, différent de 0. */
export function saisirSalaire(mois: Mois, ctx: Contexte, montants: { readonly netImposable?: Centimes | null; readonly indemnites?: Centimes | null }): Mois {
  const v = verrou(mois, ctx.annees); if (v) throw new ModificationRefusee(v);
  if ((montants.netImposable ?? 0) < 0 || (montants.indemnites ?? 0) < 0) throw new ModificationRefusee("montant-negatif");
  const neuf = { ...mois, ...montants };
  return identique(neuf, mois) ? mois : { ...neuf, modifieLe: ctx.maintenant };
}
export function cloturer(mois: Mois, ctx: Contexte): Resultat<"cloture"> {
  const manque = manquePourCloturer(mois, ctx);
  return manque.length ? { etat: "refuse", manque } : { etat: "cloture", mois: { ...mois, cloture: true, modifieLe: ctx.maintenant } };
}
/** Les présences restent validées. Refusé si l'année est déclarée : la rouvrir d'abord. */
export function rouvrir(mois: Mois, ctx: Contexte): { readonly etat: "rouvert"; readonly mois: Mois } | { readonly etat: "refuse"; readonly raison: "annee-declaree" } {
  if (verrou(mois, ctx.annees) === "annee-declaree") return { etat: "refuse", raison: "annee-declaree" };
  return { etat: "rouvert", mois: mois.cloture ? { ...mois, cloture: false, modifieLe: ctx.maintenant } : mois };
}

/** Un mois commencé porte au moins un jour ou un montant. */
export const commence = (mois: Mois): boolean => mois.jours.length > 0 || mois.netImposable !== null || mois.indemnites !== null;
export const salaireSaisi = (mois: Mois, ctx: Pick<Contexte, "ficheEmployeur">): boolean => mois.netImposable !== null && !indemnitesManquent(mois, ctx);

export type EtapeMois = "a-venir" | "vide" | "presences" | "salaire" | "a-cloturer" | "cloture";
/** Prochaine chose à faire. */
export function etapeMois(mois: Mois, ctx: Pick<Contexte, "enfants" | "aujourdhui" | "ficheEmployeur">): EtapeMois {
  if (mois.cloture) return "cloture";
  if (!commence(mois) && !mois.presencesValidees) return bornesMois(mois.annee, mois.mois).premier > ctx.aujourdhui ? "a-venir" : "vide";
  if (!mois.presencesValidees || pointsACompleter(mois, ctx.enfants, ctx.aujourdhui).length) return "presences";
  return salaireSaisi(mois, ctx) ? "a-cloturer" : "salaire";
}

/**
 * Montant très différent des autres mois clôturés (faute de virgule ?) : rend leur valeur médiane, sinon null.
 * Seuils : 2 fois plus ou moins pour le net imposable, 3 fois pour les indemnités, à partir de 3 mois de comparaison.
 */
export function montantInhabituel(mois: readonly Mois[], celuiCi: Pick<Mois, "annee" | "mois">, champ: "netImposable" | "indemnites", valeur: Centimes | null): Centimes | null {
  if (!valeur) return null;
  const l = vivants(mois).filter((m) => m.cloture && !(m.annee === celuiCi.annee && m.mois === celuiCi.mois)).map((m) => m[champ]).filter((x): x is Centimes => x !== null && x > 0).sort((a, b) => a - b);
  const milieu = l[Math.floor(l.length / 2)], k = champ === "indemnites" ? 3 : 2;
  return l.length < 3 || milieu === undefined ? null : valeur > milieu * k || valeur * k < milieu ? milieu : null;
}
