import { estDeclaree, identique, ModificationRefusee, reglagesAnnee, vivants, type Contexte } from "./contexte.ts";
import { bilanAnnee, bilanMois, manqueAuBilan, montantsAGarder, type ManqueAnnee } from "./bilan.ts";
import type { Annee, Dossier, Employeur, Mois } from "./modele.ts";
import { commence } from "./mois.ts";
import { bareme as baremeDe, type Bareme } from "./smic.ts";
import { somme, type Centimes } from "./types.ts";

export const manquePourDeclarer = (mois: readonly Mois[], annee: Annee, ctx: Contexte, bareme: Bareme): ManqueAnnee[] => manqueAuBilan(bilanAnnee(mois, annee, ctx, bareme));
/** Marque l'année comme déclarée et garde les montants reportés (sans abattement : le salaire seul) : sa règle du SMIC, ses mois et ses réglages ne changent plus. */
export function declarerAnnee(mois: readonly Mois[], annee: Annee, ctx: Contexte, bareme: Bareme): { readonly etat: "declaree"; readonly annee: Annee } | { readonly etat: "refuse"; readonly manque: readonly ManqueAnnee[] } {
  if (annee.declaree) return { etat: "declaree", annee };
  const b = bilanAnnee(mois, annee, ctx, bareme), manque = manqueAuBilan(b);
  return manque.length ? { etat: "refuse", manque } : { etat: "declaree", annee: { ...annee, declaree: true, montantsDeclares: montantsAGarder(b), employeurDeclare: annee.employeurDeclare ?? ctx.ficheEmployeur?.type ?? "collectivite", declarantDeclare: annee.declarantDeclare ?? ctx.reglages?.declarant ?? 1, modifieLe: ctx.maintenant } };
}
/** Ce dont dépendent les cases : ce qui est connu de cette année-là (déclarée, rouverte, ou d'avant un changement d'employeur) ; sinon, les réglages d'aujourd'hui. */
export const reportDe = (annee: Annee, d: Pick<Dossier, "ficheEmployeur" | "reglages">): { readonly employeur: Employeur["type"]; readonly declarant: 1 | 2 } =>
  annee.declaree ? { employeur: annee.employeurDeclare ?? "collectivite", declarant: annee.declarantDeclare ?? 1 } : { employeur: annee.employeurDeclare ?? d.ficheEmployeur.type, declarant: annee.declarantDeclare ?? d.reglages.declarant };

// --- Employeur différent selon les années
/** Sans réponse, le logiciel fait comme pour un organisme. */
const typeConnu = (e: Pick<Employeur, "type">): NonNullable<Employeur["type"]> => e.type ?? "collectivite";
/** Vrai si l'employeur de cette année-là peut ne pas être celui d'aujourd'hui : à demander avant de déclarer. */
export function employeurAPreciser(annee: Annee, d: Pick<Dossier, "ficheEmployeur" | "annees">): boolean {
  if (annee.declaree) return false;
  const ici = typeConnu(d.ficheEmployeur), autre = (a: Annee): boolean => a.employeurDeclare !== null && a.employeurDeclare !== ici;
  return annee.employeurDeclare !== null ? autre(annee) : vivants(d.annees).some((a) => a.annee > annee.annee && autre(a));
}
/** Avant un changement d'employeur : les années déjà commencées et pas déclarées, qui gardent l'ancien. Rend seulement celles à écrire. */
export function anneesAvantChangement(d: Pick<Dossier, "ficheEmployeur" | "annees" | "mois">, apres: Employeur, maintenant: string): Annee[] {
  const avant = d.ficheEmployeur.type; if (avant === null || avant === typeConnu(apres)) return [];
  const annees = new Set([...vivants(d.annees), ...vivants(d.mois).filter(commence)].map((x) => x.annee));
  return [...annees].sort((a, b) => a - b).map((n) => reglagesAnnee(d.annees, n, maintenant)).filter((a) => !a.declaree && a.employeurDeclare === null).map((a) => ({ ...a, employeurDeclare: avant, modifieLe: maintenant }));
}
export function preciserAnnee(annee: Annee, r: Partial<Pick<Annee, "employeurDeclare" | "declarantDeclare">>, maintenant: string): Annee {
  if (annee.declaree) throw new ModificationRefusee("annee-declaree");
  return { ...annee, ...r, modifieLe: maintenant };
}
/** Toute correction devra aussi être faite sur la déclaration. L'employeur et le déclarant de cette année-là restent connus. */
export const rouvrirAnnee = (annee: Annee, maintenant: string): Annee => (annee.declaree ? { ...annee, declaree: false, montantsDeclares: null, modifieLe: maintenant } : annee);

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
