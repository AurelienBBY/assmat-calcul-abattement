import { centimes, somme, type Centimes } from "./types.ts";
import type { Annee, Creneau, Enfant, Jour, Mois, Presence } from "./modele.ts";
import { smicPour } from "./smic.ts";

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

function majore(p: Presence, jour: Jour, enfants: readonly Enfant[]): boolean {
  const qui = p.qui;
  if (qui.type !== "enfant") return false;
  return enfants.find((x) => x.id === qui.enfant)?.salaireMajore.some((m) => m.du <= jour.date && (m.au === null || jour.date <= m.au)) ?? false;
}

export function abattementJour(jour: Jour, annee: Annee, enfants: readonly Enfant[]): Centimes {
  if (jour.sansAccueil !== null) return centimes(0);
  const smic = smicPour(jour.date, annee);
  if (smic === null) return centimes(0);
  return somme(jour.presences.map((p) => {
    if (p.absent) return centimes(0);
    const d = duree(p.creneaux);
    return d.etat === "ok" ? abattementEnfant(d.minutes, smic, majore(p, jour, enfants) ? COEFFICIENT_MAJORE : COEFFICIENT) : centimes(0);
  }));
}

export const abattementMois = (mois: Mois, annee: Annee, enfants: readonly Enfant[]): Centimes => somme(mois.jours.map((j) => abattementJour(j, annee, enfants)));

export interface TotalAnnee { readonly recu: Centimes; readonly abattement: Centimes; readonly resteImposable: Centimes }
/** Le plancher à 0 s'applique une seule fois, sur l'année : un mois négatif se déduit des autres. */
export function totalAnnee(mois: readonly Mois[], annee: Annee, enfants: readonly Enfant[]): TotalAnnee {
  const l = mois.filter((m) => m.annee === annee.annee && m.supprimeLe === null);
  const recu = somme(l.map((m) => centimes((m.netImposable ?? 0) + (m.indemnites ?? 0)))), abattement = somme(l.map((m) => abattementMois(m, annee, enfants)));
  return { recu, abattement, resteImposable: centimes(Math.max(0, recu - abattement)) };
}
