import { estDeclaree, identique, ModificationRefusee, reglagesAnnee, vivants, type Contexte } from "./contexte.ts";
import { bilanAnnee, bilanMois } from "./bilan.ts";
import type { Annee, Dossier, Mois } from "./modele.ts";
import { bareme as baremeDe, type Bareme } from "./smic.ts";
import { somme, type Centimes } from "./types.ts";

export type ManqueAnnee = { readonly type: "mois-a-cloturer"; readonly mois: readonly number[] } | { readonly type: "smic-manquant" };
export const moisAnnee = (mois: readonly Mois[], annee: number): Mois[] => vivants(mois).filter((m) => m.annee === annee);

export function manquePourDeclarer(mois: readonly Mois[], annee: Annee, ctx: Contexte, bareme: Bareme): ManqueAnnee[] {
  const b = bilanAnnee(mois, annee, ctx, bareme), reste = Array.from({ length: 12 }, (_, i) => i + 1).filter((m) => !b.clotures.includes(m)), l: ManqueAnnee[] = [];
  if (reste.length) l.push({ type: "mois-a-cloturer", mois: reste });
  if (b.smicManquant) l.push({ type: "smic-manquant" });
  return l;
}
/** Marque l'année comme déclarée : sa règle du SMIC, ses mois et ses réglages ne changent plus. */
export function declarerAnnee(mois: readonly Mois[], annee: Annee, ctx: Contexte, bareme: Bareme): { readonly etat: "declaree"; readonly annee: Annee } | { readonly etat: "refuse"; readonly manque: readonly ManqueAnnee[] } {
  if (annee.declaree) return { etat: "declaree", annee };
  const manque = manquePourDeclarer(mois, annee, ctx, bareme);
  return manque.length ? { etat: "refuse", manque } : { etat: "declaree", annee: { ...annee, declaree: true, modifieLe: ctx.maintenant } };
}
/** Toute correction devra aussi être faite sur la déclaration. */
export const rouvrirAnnee = (annee: Annee, maintenant: string): Annee => (annee.declaree ? { ...annee, declaree: false, modifieLe: maintenant } : annee);

/** Règle du SMIC, SMIC imposé et RTT. Refusé si l'année est déclarée. */
export function reglerAnnee(annee: Annee, r: Partial<Pick<Annee, "regleSmic" | "smicImpose" | "rtt">>, maintenant: string): Annee {
  if (annee.declaree) throw new ModificationRefusee("annee-declaree");
  if (r.rtt) {
    const a = String(annee.annee);
    if (r.rtt.au < r.rtt.du) throw new ModificationRefusee("dates-inversees");
    if (!r.rtt.du.startsWith(a) || !r.rtt.au.startsWith(a)) throw new ModificationRefusee("rtt-hors-annee");
  }
  const neuve = { ...annee, ...r };
  return identique(neuve, annee) ? annee : { ...neuve, modifieLe: maintenant };
}

interface Montants { readonly abattement: Centimes; readonly repas: Centimes }
export type EffetReglage =
  | { readonly etat: "libre" }
  /** Le réglage changerait une année déclarée : à refuser. */
  | { readonly etat: "refuse"; readonly annees: readonly number[] }
  /** Des mois clôturés changeraient : à confirmer, avec leurs totaux avant et après. */
  | { readonly etat: "a-confirmer"; readonly mois: readonly { readonly annee: number; readonly mois: number }[]; readonly avant: Montants; readonly apres: Montants };
/** À appeler avant d'enregistrer un réglage qui touche les montants : SMIC, règle, salaire majoré, repas. */
export function effetReglage(avant: Dossier, apres: Dossier, maintenant: string): EffetReglage {
  const calcul = (d: Dossier, m: Mois): Montants => { const b = bilanMois(m, reglagesAnnee(d.annees, m.annee, maintenant), d.enfants, baremeDe(d.smicAjoutes)); return { abattement: b.abattement, repas: b.repas.montant ?? somme([]) }; };
  const bouge = vivants(avant.mois).map((m) => ({ m, a: calcul(avant, m), b: calcul(apres, m) })).filter((x) => !identique(x.a, x.b));
  const declarees = [...new Set(bouge.map((x) => x.m.annee))].filter((a) => estDeclaree(avant.annees, a)).sort();
  if (declarees.length) return { etat: "refuse", annees: declarees };
  const clos = bouge.filter((x) => x.m.cloture), total = (k: "a" | "b"): Montants => ({ abattement: somme(clos.map((x) => x[k].abattement)), repas: somme(clos.map((x) => x[k].repas)) });
  return clos.length ? { etat: "a-confirmer", mois: clos.map((x) => ({ annee: x.m.annee, mois: x.m.mois })), avant: total("a"), apres: total("b") } : { etat: "libre" };
}
