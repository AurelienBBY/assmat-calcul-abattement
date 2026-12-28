/** Heures supplémentaires : la règle est une donnée (`Regle`), le calcul est le même pour tous les employeurs. Rien ici ne touche à l'abattement. */
import { ajouterJours, bornesMois, jourSemaine, lundiDe } from "../../core/calendrier.ts";
import { vivants } from "../../core/contexte.ts";
import type { Creneau, Jour, Mois } from "../../core/modele.ts";
import { commence } from "../../core/mois.ts";
import type { DateIso } from "../../core/types.ts";

export interface Regle {
  /** Au-delà de tant de minutes dans la journée. null : pas de seuil par jour. */
  readonly seuilJour: number | null;
  /** Au-delà de tant de minutes du lundi au dimanche. null : pas de seuil par semaine. */
  readonly seuilSemaine: number | null;
  /** « commence » : toute tranche commencée compte ; « plein » : seulement les tranches entières. 1 minute : aucun arrondi. */
  readonly arrondi: { readonly minutes: number; readonly sens: "commence" | "plein" };
  readonly reunions: boolean;
  /** « amplitude » : de la première arrivée au dernier départ ; « presence » : seulement quand un enfant est là. */
  readonly duree: "amplitude" | "presence";
  /** « enfant » : chaque enfant a son propre compte (un contrat par enfant). Les réunions n'y entrent pas. */
  readonly par: "ensemble" | "enfant";
}

type Plage = readonly [number, number];
function union(l: readonly Plage[]): [number, number][] {
  const out: [number, number][] = [];
  for (const [a, b] of [...l].sort((x, y) => x[0] - y[0])) {
    const dernier = out[out.length - 1];
    if (dernier && a <= dernier[1]) dernier[1] = Math.max(dernier[1], b); else out.push([a, b]);
  }
  return out;
}
const mesurer = (l: readonly Plage[]): number => union(l).reduce((t, [a, b]) => t + b - a, 0);
const bornes = (c: Creneau): Plage | null => (c.arrivee === null || c.depart === null || c.depart <= c.arrivee ? null : [c.arrivee, c.depart]);
export const arrondir = (minutes: number, a: Regle["arrondi"]): number => (a.sens === "commence" ? Math.ceil(minutes / a.minutes) : Math.floor(minutes / a.minutes)) * a.minutes;

/** Un compte par enfant, ou un seul. `reunionSeule` : aucun enfant ce jour-là, toute la réunion compte. */
interface Compte { readonly minutes: number; readonly reunionSeule: boolean }
export type Journee = { readonly etat: "aucune" | "incomplet" } | { readonly etat: "ok"; readonly comptes: ReadonlyMap<string, Compte> };
export function journee(jour: Jour, r: Regle): Journee {
  if (jour.sansAccueil !== null) return { etat: "aucune" };
  const parCompte = new Map<string, Plage[]>(), reunions: Plage[] = [];
  for (const p of jour.presences) {
    if (p.absent) continue;
    const cle = r.par === "ensemble" ? "" : p.qui.type === "enfant" ? `e:${p.qui.enfant}` : `r:${p.qui.prenom.trim()}`;
    for (const c of p.creneaux) {
      if (c.arrivee === null && c.depart === null) continue;
      const b = bornes(c); if (!b) return { etat: "incomplet" };
      parCompte.set(cle, [...(parCompte.get(cle) ?? []), b]);
    }
  }
  if (r.reunions && r.par === "ensemble") for (const c of jour.reunions) { const b = bornes(c); if (!b) return { etat: "incomplet" }; reunions.push(b); }
  if (!parCompte.size && !reunions.length) return { etat: "aucune" };
  if (!parCompte.size) return { etat: "ok", comptes: new Map([["", { minutes: mesurer(reunions), reunionSeule: true }]]) };
  return { etat: "ok", comptes: new Map([...parCompte].map(([cle, l]) => {
    const enfants: Plage[] = r.duree === "amplitude" ? [[Math.min(...l.map((x) => x[0])), Math.max(...l.map((x) => x[1]))]] : l;
    return [cle, { minutes: mesurer([...enfants, ...reunions]), reunionSeule: false }];
  })) };
}
/** Avant arrondi. */
const enPlusDuJour = (c: Compte, r: Regle): number => (r.seuilJour === null ? 0 : c.reunionSeule ? c.minutes : Math.max(0, c.minutes - r.seuilJour));

export interface Ligne {
  /** Le jour, ou le dernier jour compté de la semaine. */
  readonly date: DateIso;
  /** Lundi, si la ligne vient du seuil par semaine. */
  readonly semaine: DateIso | null;
  readonly totalMinutes: number;
  readonly duesMinutes: number;
  readonly reunionSeule: boolean;
}
export interface HeuresSup {
  readonly duesMinutes: number;
  readonly lignes: readonly Ligne[];
  /** Journées à l'horaire incomplet, pas comptées. */
  readonly incomplets: readonly DateIso[];
}

/**
 * Les heures d'un mois. `avant` : seulement les jours strictement avant cette date, sauf dans un mois clôturé ; null : tout.
 * Une semaine à cheval sur deux mois compte en entier dans le mois où elle finit (son dimanche), ou dans celui où elle commence tant que rien
 * n'est saisi le mois suivant : aucun texte officiel trouvé ne le précise.
 * Avec les deux seuils, une heure déjà comptée dans sa journée ne l'est pas une seconde fois dans la semaine.
 */
export function heuresDuMois(mois: readonly Mois[], annee: number, numero: number, r: Regle, avant: DateIso | null): HeuresSup {
  const { premier, dernier } = bornesMois(annee, numero), lignes: Ligne[] = [], incomplets = new Set<DateIso>();
  const jours = vivants(mois).flatMap((m) => m.jours.filter((j) => j.date <= dernier && j.date >= lundiDe(premier) && (avant === null || m.cloture || j.date < avant))).sort((a, b) => (a.date < b.date ? -1 : 1));
  const lus = jours.map((j) => ({ date: j.date, ...journee(j, r) }));

  if (r.seuilJour !== null) for (const j of lus) {
    if (j.date < premier) continue;
    if (j.etat === "incomplet") incomplets.add(j.date);
    if (j.etat !== "ok") continue;
    const comptes = [...j.comptes.values()], duesMinutes = comptes.reduce((t, c) => t + arrondir(enPlusDuJour(c, r), r.arrondi), 0);
    if (duesMinutes) lignes.push({ date: j.date, semaine: null, totalMinutes: Math.max(...comptes.map((c) => c.minutes)), duesMinutes, reunionSeule: comptes.some((c) => c.reunionSeule) });
  }
  const { seuilSemaine } = r;
  if (seuilSemaine !== null) for (let lundi = lundiDe(premier); ajouterJours(lundi, 6) <= dernier || (lundi <= dernier && semaineCoupee(mois, annee, numero)?.ici); lundi = ajouterJours(lundi, 7)) {
    const siens = lus.filter((j) => lundiDe(j.date) === lundi), totaux = new Map<string, { minutes: number; deja: number }>();
    let date: DateIso | null = null;
    for (const j of siens) {
      if (j.etat === "incomplet") incomplets.add(j.date);
      if (j.etat !== "ok") continue;
      date = j.date;
      for (const [cle, c] of j.comptes) { const t = totaux.get(cle) ?? { minutes: 0, deja: 0 }; totaux.set(cle, { minutes: t.minutes + c.minutes, deja: t.deja + enPlusDuJour(c, r) }); }
    }
    const comptes = [...totaux.values()], duesMinutes = comptes.reduce((t, c) => t + arrondir(Math.max(0, c.minutes - seuilSemaine - c.deja), r.arrondi), 0);
    if (date && duesMinutes) lignes.push({ date, semaine: lundi, totalMinutes: Math.max(...comptes.map((c) => c.minutes)), duesMinutes, reunionSeule: false });
  }
  return { duesMinutes: lignes.reduce((t, l) => t + l.duesMinutes, 0), lignes: lignes.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)), incomplets: [...incomplets].sort() };
}

/** Total de l'année : les mois clôturés, ou tous les mois commencés jusqu'à `avant`. */
export function heuresDeLAnnee(mois: readonly Mois[], annee: number, r: Regle, avant: DateIso | null, seulementClotures: boolean): number {
  return vivants(mois).filter((m) => m.annee === annee && (m.cloture || (!seulementClotures && commence(m)))).reduce((t, m) => t + heuresDuMois(mois, annee, m.mois, r, m.cloture ? null : avant).duesMinutes, 0);
}
/** Dernière semaine du mois, si elle finit le mois suivant. `ici` : rien n'est saisi le mois suivant, elle est donc comptée dans celui-ci. */
export function semaineCoupee(mois: readonly Mois[], annee: number, numero: number): { readonly lundi: DateIso; readonly ici: boolean } | null {
  const { dernier } = bornesMois(annee, numero); if (jourSemaine(dernier) === 6) return null;
  const [a, n] = numero === 12 ? [annee + 1, 1] : [annee, numero + 1];
  return { lundi: lundiDe(dernier), ici: !vivants(mois).some((m) => m.annee === a && m.mois === n && (m.cloture || commence(m))) };
}
