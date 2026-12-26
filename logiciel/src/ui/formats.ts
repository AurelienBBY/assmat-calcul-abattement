/** Affichage et lecture en français. Aucun nombre à virgule : montants en centimes, heures et durées en minutes. */
import { centimes, type Centimes, type DateIso, type Minutes } from "../core/types.ts";

const ESPACE = "\u00a0", FINE = "\u202f";
const deux = (n: number): string => String(n).padStart(2, "0");

/** Résultat d'une lecture. « incompris » n'est jamais confondu avec « vide ». */
export type Lecture<T> = { readonly etat: "ok"; readonly valeur: T } | { readonly etat: "vide" } | { readonly etat: "incompris" };
const ok = <T>(valeur: T): Lecture<T> => ({ etat: "ok", valeur });
const VIDE = { etat: "vide" } as const, INCOMPRIS = { etat: "incompris" } as const;

// ---------------------------------------------------------------- Montants
/** « 1 850,40 » */
export function montantNu(m: Centimes): string {
  const n = Math.abs(m), euros = String(Math.floor(n / 100)).replace(/\B(?=(\d{3})+$)/g, FINE);
  return `${m < 0 ? "−" : ""}${euros},${deux(n % 100)}`;
}
/** « 1 850,40 € » */
export const montant = (m: Centimes): string => `${montantNu(m)}${ESPACE}€`;

/**
 * « 1 850,40 », « 1850.4 », « 1.850,40 € », « € 12,50 », « ,50 ». Un doute = incompris : « 1.850 » peut valoir 1,85 ou 1850,
 * « 45 50 » peut valoir 45,50 ou 4550. Les espaces ne séparent donc que des milliers.
 * Les montants négatifs sont refusés : aucun ne se saisit.
 */
export function lireMontant(texte: string): Lecture<Centimes> {
  const brut = texte.trim();
  if (brut === "") return VIDE;
  const t = brut.startsWith("€") ? brut.slice(1).trim() : brut.replace(/\s*(€|euros?)$/i, "");
  const m = /^(?=.*\d)(\d*|\d{1,3}(?:\s\d{3})+|\d{1,3}(?:\.\d{3})+(?=,))(?:[,.](\d{0,2}))?$/.exec(t);
  if (!m) return INCOMPRIS;
  const euros = (m[1] ?? "").replace(/[\s.]/g, "");
  if (euros.length > 9) return INCOMPRIS;
  return ok(centimes(Number(euros) * 100 + Number((m[2] ?? "").padEnd(2, "0"))));
}

// ---------------------------------------------------------------- Heures et durées
/** « 8h30 », « 17h » */
export const heure = (m: Minutes): string => `${Math.floor(m / 60)}h${m % 60 ? deux(m % 60) : ""}`;

/** « 8h30 », « 830 », « 8:30 », « 8.30 », « 8 h », « 8 », « 8h30min ». « 8h5 » est refusé : 8h05 ou 8h50 ? */
export function lireHeureSaisie(texte: string): Lecture<Minutes> {
  const t = texte.toLowerCase().replace(/\s+/g, "");
  if (t === "") return VIDE;
  const m = /^(\d{1,2})(?:[h:.,](?:(\d{2})(?:min)?)?)?$/.exec(t) ?? /^(\d{1,2})(\d{2})$/.exec(t);
  if (!m) return INCOMPRIS;
  const h = Number(m[1]), min = Number(m[2] ?? 0);
  return h < 24 && min < 60 ? ok((h * 60 + min) as Minutes) : INCOMPRIS;
}

/** « 45 min », « 8 h », « 8 h 05 » */
export function duree(minutes: number): string {
  const n = Math.abs(minutes), h = Math.floor(n / 60), m = n % 60, signe = minutes < 0 ? "−" : "";
  if (n === 0) return `0${ESPACE}h`;
  if (h === 0) return `${signe}${m}${ESPACE}min`;
  return `${signe}${h}${ESPACE}h${m ? ESPACE + deux(m) : ""}`;
}

// ---------------------------------------------------------------- Dates
export const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"] as const;
const COURTS = ["janv.", "févr.", "mars", "avril", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."] as const;
const JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"] as const;

function nomDans(liste: readonly string[], mois: number): string {
  const nom = liste[mois - 1];
  if (nom === undefined) throw new RangeError(`Mois inconnu : ${mois}`);
  return nom;
}
/** De 1 à 12, comme dans les données. */
export const nomMois = (mois: number): string => nomDans(MOIS, mois);
export const nomMoisCourt = (mois: number): string => nomDans(COURTS, mois);
/** « décembre 2026 » */
export const moisAnnee = (annee: number, mois: number): string => `${nomMois(mois)} ${annee}`;

function morceaux(d: DateIso): { jour: string; semaine: string; mois: string; annee: string } {
  const j = new Date(`${d}T00:00:00Z`), n = j.getUTCDate();
  return { jour: n === 1 ? "1er" : String(n), semaine: JOURS[j.getUTCDay()] ?? "", mois: nomMois(j.getUTCMonth() + 1), annee: d.slice(0, 4) };
}
/** « lundi 29 septembre » */
export const dateLongue = (d: DateIso): string => { const x = morceaux(d); return `${x.semaine} ${x.jour} ${x.mois}`; };
/** « 1er octobre 2026 » */
export const dateComplete = (d: DateIso): string => { const x = morceaux(d); return `${x.jour} ${x.mois} ${x.annee}`; };

// ---------------------------------------------------------------- Mots
export const majuscule = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
/** « d'avril », « de mars », « d'Inès » */
export const de = (nom: string): string => (/^[aeiouyhâàéèêëîïôöûü]/i.test(nom) ? "d'" : "de ") + nom;
/** « 1 jour », « 2 jours », « 0 jour » ; « 2 mois » avec un pluriel donné. */
export const pluriel = (n: number, un: string, plusieurs = `${un}s`): string => `${n}${ESPACE}${Math.abs(n) >= 2 ? plusieurs : un}`;
