import { estDeclaree, identique, ModificationRefusee, reglagesAnnee, vivants, type Contexte } from "./contexte.ts";
import { bilanAnnee, bilanMois, manqueAuBilan, montantsAGarder, type ManqueAnnee } from "./bilan.ts";
import type { Annee, Dossier, Employeur, Mois } from "./modele.ts";
import { bareme as baremeDe, type Bareme } from "./smic.ts";
import { somme, type Centimes } from "./types.ts";

export const manquePourDeclarer = (mois: readonly Mois[], annee: Annee, ctx: Contexte, bareme: Bareme): ManqueAnnee[] => manqueAuBilan(bilanAnnee(mois, annee, ctx, bareme));
/** Marque l'année comme déclarée et garde les montants reportés (sans abattement : le salaire seul) : sa règle du SMIC, ses mois et ses réglages ne changent plus. */
export function declarerAnnee(mois: readonly Mois[], annee: Annee, ctx: Contexte, bareme: Bareme): { readonly etat: "declaree"; readonly annee: Annee } | { readonly etat: "refuse"; readonly manque: readonly ManqueAnnee[] } {
  if (annee.declaree) return { etat: "declaree", annee };
  const b = bilanAnnee(mois, annee, ctx, bareme), manque = manqueAuBilan(b);
  return manque.length ? { etat: "refuse", manque } : { etat: "declaree", annee: { ...annee, declaree: true, montantsDeclares: montantsAGarder(b), employeurDeclare: ctx.ficheEmployeur?.type ?? "collectivite", declarantDeclare: ctx.reglages?.declarant ?? 1, modifieLe: ctx.maintenant } };
}
/** Ce dont dépendent les cases : pour une année déclarée, ce qui valait ce jour-là ; sinon, les réglages d'aujourd'hui. */
export const reportDe = (annee: Annee, d: Pick<Dossier, "ficheEmployeur" | "reglages">): { readonly employeur: Employeur["type"]; readonly declarant: 1 | 2 } =>
  annee.declaree ? { employeur: annee.employeurDeclare ?? "collectivite", declarant: annee.declarantDeclare ?? 1 } : { employeur: d.ficheEmployeur.type, declarant: d.reglages.declarant };
/** Toute correction devra aussi être faite sur la déclaration. */
export const rouvrirAnnee = (annee: Annee, maintenant: string): Annee => (annee.declaree ? { ...annee, declaree: false, montantsDeclares: null, employeurDeclare: null, declarantDeclare: null, modifieLe: maintenant } : annee);

/** Règle du SMIC, SMIC imposé et forfait repas. Refusé si l'année est déclarée. */
export function reglerAnnee(annee: Annee, r: Partial<Pick<Annee, "regleSmic" | "smicImpose" | "forfaitRepas">>, maintenant: string): Annee {
  if (annee.declaree) throw new ModificationRefusee("annee-declaree");
  const neuve = { ...annee, ...r };
  return identique(neuve, annee) ? annee : { ...neuve, modifieLe: maintenant };
}

interface Effet { readonly abattement: Centimes; readonly repas: Centimes }
export type EffetReglage =
  | { readonly etat: "libre" }
  /** Le réglage changerait une année déclarée : à refuser. */
  | { readonly etat: "refuse"; readonly annees: readonly number[] }
  /** Des mois clôturés changeraient : à confirmer, avec leurs totaux avant et après. */
  | { readonly etat: "a-confirmer"; readonly mois: readonly { readonly annee: number; readonly mois: number }[]; readonly avant: Effet; readonly apres: Effet };
/** À appeler avant d'enregistrer un réglage qui touche les montants : SMIC, règle, salaire majoré, repas. */
export function effetReglage(avant: Dossier, apres: Dossier, maintenant: string): EffetReglage {
  const calcul = (d: Dossier, m: Mois): Effet => { const b = bilanMois(m, reglagesAnnee(d.annees, m.annee, maintenant), d.enfants, baremeDe(d.smicAjoutes)); return { abattement: b.abattement, repas: b.repas.montant }; };
  const bouge = vivants(avant.mois).map((m) => ({ m, a: calcul(avant, m), b: calcul(apres, m) })).filter((x) => !identique(x.a, x.b));
  const declarees = [...new Set(bouge.map((x) => x.m.annee))].filter((a) => estDeclaree(avant.annees, a)).sort();
  if (declarees.length) return { etat: "refuse", annees: declarees };
  const clos = bouge.filter((x) => x.m.cloture), total = (k: "a" | "b"): Effet => ({ abattement: somme(clos.map((x) => x[k].abattement)), repas: somme(clos.map((x) => x[k].repas)) });
  return clos.length ? { etat: "a-confirmer", mois: clos.map((x) => ({ annee: x.m.annee, mois: x.m.mois })), avant: total("a"), apres: total("b") } : { etat: "libre" };
}
