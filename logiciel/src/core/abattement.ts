import { centimes, somme, type Centimes, type DateIso } from "./types.ts";
import type { Annee, Creneau, Enfant, Jour, Mois, Presence } from "./modele.ts";
import { smicPour, type Bareme } from "./smic.ts";

/** Article 80 sexies du CGI : 3 × SMIC par enfant pour 8 h ou plus (4 × si le salaire est majoré), en proportion en dessous. */
export const COEFFICIENT = 3, COEFFICIENT_MAJORE = 4, JOURNEE_PLEINE = 480;

export type Duree = { readonly etat: "ok"; readonly minutes: number } | { readonly etat: "vide" | "incomplet" };

export function duree(creneaux: readonly Creneau[]): Duree {
  let total = 0, remplis = 0;
  for (const c of creneaux) {
    if (c.arrivee === null && c.depart === null) continue;
    remplis++;
    if (c.arrivee === null || c.depart === null || c.depart <= c.arrivee) return { etat: "incomplet" }; // jamais de calcul silencieux
    total += c.depart - c.arrivee;
  }
  return remplis ? { etat: "ok", minutes: total } : { etat: "vide" };
}

/** Arrondi au centime, une fois par enfant et par jour. Calcul sur des entiers : pas d'erreur de virgule. */
export function abattementEnfant(minutes: number, smic: Centimes, coefficient: number = COEFFICIENT): Centimes {
  const forfait = smic * coefficient;
  return centimes(minutes >= JOURNEE_PLEINE ? forfait : Math.floor((2 * forfait * minutes + JOURNEE_PLEINE) / (2 * JOURNEE_PLEINE)));
}

/** Salaire majoré ce jour-là (article 80 sexies : enfant handicapé, malade ou inadapté). Jamais pour un relais. */
export function majore(p: Presence, date: DateIso, enfants: readonly Enfant[]): boolean {
  const qui = p.qui;
  if (qui.type !== "enfant") return false;
  return enfants.find((x) => x.id === qui.enfant)?.salaireMajore.some((m) => m.du <= date && (m.au === null || date <= m.au)) ?? false;
}

export type AbattementPresence =
  | { readonly etat: "ok"; readonly minutes: number; readonly majore: boolean; readonly montant: Centimes }
  | { readonly etat: "absent" | "vide" | "incomplet" | "sans-smic" };
export function abattementPresence(p: Presence, date: DateIso, annee: Annee, enfants: readonly Enfant[], bareme: Bareme): AbattementPresence {
  if (p.absent) return { etat: "absent" };
  const d = duree(p.creneaux);
  if (d.etat !== "ok") return d;
  const smic = smicPour(date, annee, bareme);
  if (smic === null) return { etat: "sans-smic" };
  const m = majore(p, date, enfants);
  return { etat: "ok", minutes: d.minutes, majore: m, montant: abattementEnfant(d.minutes, smic, m ? COEFFICIENT_MAJORE : COEFFICIENT) };
}

export function abattementJour(jour: Jour, annee: Annee, enfants: readonly Enfant[], bareme: Bareme): Centimes {
  if (jour.sansAccueil !== null) return centimes(0);
  return somme(jour.presences.map((p) => { const a = abattementPresence(p, jour.date, annee, enfants, bareme); return a.etat === "ok" ? a.montant : centimes(0); }));
}

export const abattementMois = (mois: Mois, annee: Annee, enfants: readonly Enfant[], bareme: Bareme): Centimes => somme(mois.jours.map((j) => abattementJour(j, annee, enfants, bareme)));

export interface TotalAnnee { readonly recu: Centimes; readonly abattement: Centimes; readonly resteImposable: Centimes }
/** Le plancher à 0 s'applique une seule fois, sur l'année : un mois négatif se déduit des autres. */
export function totalAnnee(mois: readonly Mois[], annee: Annee, enfants: readonly Enfant[], bareme: Bareme): TotalAnnee {
  const l = mois.filter((m) => m.annee === annee.annee && m.supprimeLe === null);
  const recu = somme(l.map((m) => centimes((m.netImposable ?? 0) + (m.indemnites ?? 0)))), abattement = somme(l.map((m) => abattementMois(m, annee, enfants, bareme)));
  return { recu, abattement, resteImposable: centimes(Math.max(0, recu - abattement)) };
}
