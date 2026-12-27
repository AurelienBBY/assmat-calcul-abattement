/** Tableau du SMIC : ce qui vient du logiciel, ce qui a été saisi, ce qui ne peut plus bouger. */
import { COEFFICIENT } from "../../core/abattement.ts";
import { ajouterJours, anneeDe } from "../../core/calendrier.ts";
import { estDeclaree, vivants } from "../../core/contexte.ts";
import type { Dossier, SmicAjoute } from "../../core/modele.ts";
import { bareme, SMIC } from "../../core/smic.ts";
import { centimes, type Centimes, type DateIso } from "../../core/types.ts";

export interface LigneSmic extends SmicAjoute {
  readonly origine: "fourni" | "corrige" | "ajoute";
  /** Montant fourni, si la ligne a été corrigée. */
  readonly fourni: Centimes | null;
  readonly parJour: Centimes;
  /** Toutes les années saisies où ce montant sert sont déclarées. */
  readonly fige: boolean;
  readonly etat: "passe" | "en-vigueur" | "a-venir";
}
export function lignesSmic(d: Dossier, aujourdhui: DateIso): LigneSmic[] {
  const b = bareme(d.smicAjoutes), saisies = [...new Set(vivants(d.mois).map((m) => m.annee))], actuel = b.filter((x) => x.du <= aujourdhui).at(-1)?.du;
  return b.map((x, i): LigneSmic => {
    const suivant = b[i + 1]?.du, fin = suivant ? anneeDe(ajouterJours(suivant, -1)) : Infinity, annees = saisies.filter((a) => a >= anneeDe(x.du) && a <= fin), fourni = SMIC.find((s) => s.du === x.du)?.montant ?? null, saisi = d.smicAjoutes.some((s) => s.du === x.du);
    return { ...x, origine: !saisi ? "fourni" : fourni === null ? "ajoute" : "corrige", fourni: saisi ? fourni : null, parJour: centimes(x.montant * COEFFICIENT), fige: annees.length > 0 && annees.every((a) => estDeclaree(d.annees, a)), etat: x.du === actuel ? "en-vigueur" : x.du > aujourdhui ? "a-venir" : "passe" };
  });
}
/** Entre 5 € et 50 € de l'heure : au-delà, c'est une faute de frappe. */
export const SMIC_MIN = 500, SMIC_MAX = 5000;
export const avecSmic = (l: readonly SmicAjoute[], x: SmicAjoute): SmicAjoute[] => [...l.filter((s) => s.du !== x.du), x].sort((a, b) => (a.du < b.du ? -1 : 1));
export const sansSmic = (l: readonly SmicAjoute[], du: DateIso): SmicAjoute[] => l.filter((s) => s.du !== du);
