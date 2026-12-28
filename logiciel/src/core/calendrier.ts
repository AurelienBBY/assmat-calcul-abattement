import type { DateIso } from "./types.ts";

const deux = (n: number): string => String(n).padStart(2, "0");
const enUtc = (d: DateIso): Date => new Date(`${d}T00:00:00Z`);
const enIso = (d: Date): DateIso => d.toISOString().slice(0, 10) as DateIso;

/** Le mois va de 1 à 12. Un jour au-delà de la fin du mois est refusé, jamais reporté sur le mois suivant. */
export function dateDe(annee: number, mois: number, jour: number): DateIso {
  const texte = `${annee}-${deux(mois)}-${deux(jour)}`, d = new Date(Date.UTC(annee, mois - 1, jour));
  if (enIso(d) !== texte) throw new RangeError(`Date impossible : ${texte}`);
  return texte as DateIso;
}
export const anneeDe = (d: DateIso): number => Number(d.slice(0, 4));
export const moisDe = (d: DateIso): number => Number(d.slice(5, 7));
export function ajouterJours(date: DateIso, n: number): DateIso { const d = enUtc(date); d.setUTCDate(d.getUTCDate() + n); return enIso(d); }
/** 0 = lundi … 6 = dimanche, comme `Semaine` dans le modèle. */
export const jourSemaine = (d: DateIso): number => (enUtc(d).getUTCDay() + 6) % 7;
export const lundiDe = (d: DateIso): DateIso => ajouterJours(d, -jourSemaine(d));

export function bornesMois(annee: number, mois: number): { readonly premier: DateIso; readonly dernier: DateIso } {
  return { premier: dateDe(annee, mois, 1), dernier: enIso(new Date(Date.UTC(annee, mois, 0))) };
}
/** Toutes les dates, bornes comprises ; vide si la fin précède le début. */
export function datesEntre(du: DateIso, au: DateIso): DateIso[] { const l: DateIso[] = []; for (let d = du; d <= au; d = ajouterJours(d, 1)) l.push(d); return l; }
export function datesDuMois(annee: number, mois: number): DateIso[] { const b = bornesMois(annee, mois); return datesEntre(b.premier, b.dernier); }

export type Ferie = "Jour de l'an" | "Lundi de Pâques" | "Fête du Travail" | "Victoire 1945" | "Ascension" | "Lundi de Pentecôte" | "Fête nationale" | "Assomption" | "Toussaint" | "Armistice 1918" | "Noël";

/** Dimanche de Pâques, méthode de Meeus et Butcher. */
function paques(y: number): DateIso {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
  const n = h + l - 7 * Math.floor((a + 11 * h + 22 * l) / 451) + 114;
  return dateDe(y, Math.floor(n / 31), (n % 31) + 1);
}

/** Fériés de métropole (ni Alsace-Moselle, ni outre-mer). */
export function joursFeries(annee: number): ReadonlyMap<DateIso, Ferie> {
  const p = paques(annee), m = new Map<DateIso, Ferie>();
  m.set(dateDe(annee, 1, 1), "Jour de l'an"); m.set(dateDe(annee, 5, 1), "Fête du Travail"); m.set(dateDe(annee, 5, 8), "Victoire 1945");
  m.set(dateDe(annee, 7, 14), "Fête nationale"); m.set(dateDe(annee, 8, 15), "Assomption"); m.set(dateDe(annee, 11, 1), "Toussaint");
  m.set(dateDe(annee, 11, 11), "Armistice 1918"); m.set(dateDe(annee, 12, 25), "Noël");
  // En dernier, comme l'ancien outil : en 2008, l'Ascension tombe le 1er mai.
  m.set(ajouterJours(p, 1), "Lundi de Pâques"); m.set(ajouterJours(p, 39), "Ascension"); m.set(ajouterJours(p, 50), "Lundi de Pentecôte");
  return m;
}
const connus = new Map<number, ReadonlyMap<DateIso, Ferie>>(); // simple gain de temps : le résultat ne dépend que de l'année
export function ferieLe(date: DateIso): Ferie | null {
  const a = anneeDe(date); let m = connus.get(a);
  if (!m) { m = joursFeries(a); connus.set(a, m); }
  return m.get(date) ?? null;
}

export const estWeekend = (d: DateIso): boolean => jourSemaine(d) > 4;
/** Du lundi au vendredi, hors fériés. */
export const estOuvre = (d: DateIso): boolean => !estWeekend(d) && ferieLe(d) === null;
export const joursOuvres = (du: DateIso, au: DateIso): DateIso[] => datesEntre(du, au).filter(estOuvre);

/** Semaines du mois, coupées à ses bornes. Le week-end n'y figure que s'il porte une donnée, ou si un enfant y est `attendu`. */
export function semainesDuMois(mois: { readonly annee: number; readonly mois: number; readonly jours: readonly { readonly date: DateIso }[] }, attendu: (d: DateIso) => boolean): { readonly lundi: DateIso; readonly dates: readonly DateIso[] }[] {
  const saisis = new Set(mois.jours.map((j) => j.date)), out: { lundi: DateIso; dates: DateIso[] }[] = [];
  for (const d of datesDuMois(mois.annee, mois.mois)) {
    if (estWeekend(d) && !saisis.has(d) && !attendu(d)) continue;
    const lundi = lundiDe(d), derniere = out[out.length - 1];
    if (derniere?.lundi === lundi) derniere.dates.push(d); else out.push({ lundi, dates: [d] });
  }
  return out;
}
