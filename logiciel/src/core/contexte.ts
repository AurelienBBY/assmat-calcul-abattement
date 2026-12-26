import { anneeDe, bornesMois, lundiDe } from "./calendrier.ts";
import type { Annee, Dossier, Enfant, Jour, Mois, Suivi } from "./modele.ts";
import type { DateIso } from "./types.ts";

/** Ce que les règles ont besoin de savoir. `{ ...dossier, aujourdhui, maintenant }` convient, éléments supprimés compris : ils sont écartés ici. */
export interface Contexte extends Pick<Dossier, "enfants" | "absences" | "annees"> {
  readonly aujourdhui: DateIso;
  /** Date et heure notées dans `modifieLe` des éléments changés. */
  readonly maintenant: string;
}

/** Sans les éléments supprimés, que le stockage rend aussi. */
export const vivants = <T extends Suivi>(l: readonly T[]): T[] => l.filter((x) => x.supprimeLe === null);
export const enfantParId = (enfants: readonly Enfant[], id: string): Enfant | null => enfants.find((e) => e.id === id) ?? null;
export const moisVide = (annee: number, mois: number, maintenant: string): Mois => ({ annee, mois, netImposable: null, indemnites: null, presencesValidees: false, semainesRelues: [], cloture: false, jours: [], modifieLe: maintenant, supprimeLe: null });

/** Même date une autre année ; le 29 février devient le 28. */
function decaler(date: DateIso, ecart: number): DateIso {
  const a = anneeDe(date) + ecart, m = Number(date.slice(5, 7)), fin = bornesMois(a, m).dernier, d = `${a}${date.slice(4)}` as DateIso;
  return d > fin ? fin : d;
}
/** Réglages d'une année. Pas encore réglée : SMIC du jour, et les RTT de la dernière année réglée avant elle. */
export function reglagesAnnee(annees: readonly Annee[], annee: number, maintenant: string): Annee {
  const l = vivants(annees), connue = l.find((a) => a.annee === annee);
  if (connue) return connue;
  const avant = l.filter((a) => a.annee < annee).sort((a, b) => b.annee - a.annee)[0], r = avant?.rtt;
  return { annee, declaree: false, regleSmic: "jour", smicImpose: null, rtt: avant && r ? { jours: r.jours, du: decaler(r.du, annee - avant.annee), au: decaler(r.au, annee - avant.annee) } : null, modifieLe: maintenant, supprimeLe: null };
}
export const estDeclaree = (annees: readonly Annee[], annee: number): boolean => vivants(annees).some((a) => a.annee === annee && a.declaree);

export type Verrou = "annee-declaree" | "mois-cloture";
/** Pourquoi ce mois ne peut pas changer ; null s'il est ouvert. */
export const verrou = (mois: Mois, annees: readonly Annee[]): Verrou | null => (estDeclaree(annees, mois.annee) ? "annee-declaree" : mois.cloture ? "mois-cloture" : null);

export type CodeRefus = Verrou | "date-hors-du-mois" | "introuvable" | "trop-de-creneaux" | "rtt-indisponible" | "rtt-hors-annee" | "montant-negatif" | "dates-inversees" | "date-manquante";
/** Action que l'écran n'aurait pas dû proposer. Rien n'a été changé. */
export class ModificationRefusee extends Error {
  readonly code: CodeRefus;
  constructor(code: CodeRefus) { super(`Modification refusée : ${code}`); this.name = "ModificationRefusee"; this.code = code; }
}

/** Même contenu, quel que soit l'ordre des champs. */
export function identique(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null || Array.isArray(a) !== Array.isArray(b)) return false;
  const x = a as Record<string, unknown>, y = b as Record<string, unknown>, cles = Object.keys(x);
  return cles.length === Object.keys(y).length && cles.every((k) => k in y && identique(x[k], y[k]));
}

export const jourDu = (mois: Mois, date: DateIso): Jour | null => mois.jours.find((j) => j.date === date) ?? null;
const sansDonnee = (j: Jour): boolean => j.sansAccueil === null && !j.presences.length && !j.reunions.length;

/**
 * Seul passage pour changer des jours : refuse un mois verrouillé, retire la validation des présences et la
 * relecture des semaines touchées. null ou un jour sans aucune donnée retire le jour. Rien de changé : le même mois est rendu.
 */
export function remplacerJours(mois: Mois, ctx: Contexte, nouveaux: ReadonlyMap<DateIso, Jour | null>): Mois {
  const v = verrou(mois, ctx.annees); if (v) throw new ModificationRefusee(v);
  const b = bornesMois(mois.annee, mois.mois), jours = new Map(mois.jours.map((j) => [j.date, j])), semaines = new Set<DateIso>();
  for (const [date, brut] of nouveaux) {
    if (date < b.premier || date > b.dernier || (brut && brut.date !== date)) throw new ModificationRefusee("date-hors-du-mois");
    const j = brut && !sansDonnee(brut) ? brut : null;
    if (identique(j, jours.get(date) ?? null)) continue;
    if (j) jours.set(date, j); else jours.delete(date);
    semaines.add(lundiDe(date));
  }
  if (!semaines.size) return mois;
  return { ...mois, jours: [...jours.values()].sort((x, y) => (x.date < y.date ? -1 : 1)), presencesValidees: false, semainesRelues: mois.semainesRelues.filter((l) => !semaines.has(l)), modifieLe: ctx.maintenant };
}

/** Remet un jour tel qu'il était (« Annuler », « Rétablir ») : `jourDu` de l'ancien mois. */
export const remettreJour = (mois: Mois, ctx: Contexte, date: DateIso, avant: Jour | null): Mois => remplacerJours(mois, ctx, new Map([[date, avant]]));
