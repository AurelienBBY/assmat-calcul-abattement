/** Tout ce que l'écran de reprise décide et montre, sans rien écrire. */
import { bilanMois } from "../core/bilan.ts";
import { estDeclaree, reglagesAnnee, vivants, type Contexte } from "../core/contexte.ts";
import { reporterEnfant } from "../core/horaires.ts";
import { cleMois, dossierVide, type Annee, type Dossier, type Enfant, type Mois } from "../core/modele.ts";
import { bareme } from "../core/smic.ts";
import { somme, type Centimes } from "../core/types.ts";
import { reprendre, type Avertissement, type Reprise } from "./ancien-outil.ts";
import type { AnneeTrouvee, FichierChoisi } from "./fichiers.ts";
import { fusionner, prendreAncien, type Ecart } from "./fusion.ts";

export interface Plan {
  readonly reprise: Reprise;
  /** Données d'ici avec tout ce qui peut être repris sans risque ; les écarts gardent la valeur d'ici. */
  readonly dossier: Dossier;
  /** Mois repris d'office (« 2026-03 »). */
  readonly repris: readonly string[];
  readonly ecarts: readonly Ecart[];
  readonly avertissements: readonly Avertissement[];
  /** À garder pour la prochaine reprise. */
  readonly base: Dossier;
  /** Seul l'exemple des versions d'essai est ici : il laisse toute la place. */
  readonly remplaceExemple: boolean;
}

export const estExemple = (d: Dossier): boolean => d.enfants.length > 0 && d.enfants.every((e) => e.id.startsWith("exemple-"));
const auPropre = (d: Dossier): Dossier => (estExemple(d) ? { ...dossierVide(), reglages: d.reglages } : d);

/** Années dont il faut demander si elles sont déjà déclarées : la copie ne le dit pas, et rien n'est encore saisi ici. */
export const anneesADemander = (annees: readonly AnneeTrouvee[], brut: Dossier): number[] => {
  const ici = auPropre(brut);
  return annees.filter((a) => a.mois !== null && !estDeclaree(ici.annees, a.annee) && !vivants(ici.mois).some((m) => m.annee === a.annee)).map((a) => a.annee);
};
/** Proposition : une année se déclare au printemps suivant. */
export const sansDouteDeclaree = (annee: number, aujourdhui: string): boolean => `${annee + 1}-07-01` <= aujourdhui;

const simple = (t: string): string => t.normalize("NFD").replace(/\p{M}/gu, "").trim().toLowerCase();
/** Enfants saisis à la main ici avant la reprise : reconnus par leur prénom, s'il est unique des deux côtés. */
function rapprocher(ici: Dossier, anciens: readonly Enfant[]): { readonly ici: Dossier; readonly noms: readonly string[]; readonly doutes: readonly string[] } {
  const noms: string[] = [], doutes = new Set<string>(), pris = new Set(ici.enfants.map((e) => e.ancienId)), seul = (l: readonly Enfant[], n: string) => l.filter((e) => simple(e.prenom) === n).length === 1;
  const enfants = ici.enfants.map((e) => {
    const n = simple(e.prenom), a = anciens.find((x) => simple(x.prenom) === n);
    if (e.ancienId !== null || e.supprimeLe !== null || !n || !a?.ancienId) return e;
    if (pris.has(a.ancienId) || !seul(vivants(ici.enfants), n) || !seul(anciens, n)) { doutes.add(e.prenom.trim()); return e; }
    noms.push(e.prenom); return { ...e, ancienId: a.ancienId };
  });
  return { ici: noms.length ? { ...ici, enfants } : ici, noms, doutes: [...doutes] };
}

/** Années et mois du fichier, puis ce que les reprises précédentes savaient des autres années. */
function nouvelleBase(avant: Dossier | null, repris: Dossier): Dossier {
  if (!avant) return repris;
  const annees = new Set(repris.annees.map((a) => a.annee)), enfants = new Set(repris.enfants.map((e) => e.id));
  return {
    ...repris, enfants: [...repris.enfants, ...avant.enfants.filter((e) => !enfants.has(e.id))],
    annees: [...avant.annees.filter((a) => !annees.has(a.annee)), ...repris.annees].sort((a, b) => a.annee - b.annee),
    mois: [...avant.mois.filter((m) => !annees.has(m.annee)), ...repris.mois].sort((a, b) => a.annee - b.annee || a.mois - b.mois)
  };
}

export function planifier(copies: readonly FichierChoisi[], brut: Dossier, baseAvant: Dossier | null, declarees: readonly number[], maintenant: string, nouvelId?: () => string): Plan {
  const remplaceExemple = estExemple(brut), propre = auPropre(brut), avant = remplaceExemple ? null : baseAvant;
  const options = { maintenant, anneesDeclarees: [...new Set([...declarees, ...vivants(propre.annees).filter((a) => a.declaree).map((a) => a.annee)])], ...(nouvelId ? { nouvelId } : {}) };
  // Un premier passage pour les prénoms, un second avec les enfants reconnus.
  const { ici, noms, doutes } = rapprocher(propre, reprendre(copies, options).dossier.enfants);
  const reprise = reprendre(copies, { ...options, dejaConnus: ici.enfants }), f = fusionner(ici, reprise.dossier, avant);
  let dossier = f.dossier; const ecarts: Ecart[] = [];
  // Rien n'était écrit ici : il n'y a pas à choisir.
  for (const e of f.aDecider) if (e.type === "identite" && e.ici === "") dossier = prendreAncien(dossier, e, maintenant); else ecarts.push(e);
  // Année réglée ici (RTT) mais sans aucun mois : la réponse « déjà déclarée » vaut pour elle.
  const annees = dossier.annees.map((a): Annee => {
    const n = reprise.dossier.annees.find((x) => x.annee === a.annee);
    return n?.declaree && !a.declaree && declarees.includes(a.annee) && !vivants(ici.mois).some((m) => m.annee === a.annee) ? { ...a, declaree: true, regleSmic: n.regleSmic, smicImpose: n.smicImpose, montantsDeclares: n.montantsDeclares, modifieLe: maintenant } : a;
  });
  return {
    reprise, dossier: { ...dossier, annees }, repris: f.repris, ecarts: ecarts.filter((e) => !(e.type === "annee" && annees.some((a) => a.annee === e.annee && a.declaree))),
    avertissements: [...noms.map((n) => ({ ou: "Enfants", message: `« ${n} » est déjà ici : c'est le même enfant, ses présences sont réunies.` })), ...doutes.map((n) => ({ ou: "Enfants", message: `Plusieurs enfants s'appellent « ${n} ». Rien n'a été réuni : l'enfant saisi ici et ceux de l'ancien outil sont séparés.` })), ...reprise.compteRendu.avertissements],
    base: nouvelleBase(avant, reprise.dossier), remplaceExemple
  };
}

/** `anciens` : écarts pour lesquels la valeur de l'ancien outil est choisie. */
export function appliquer(plan: Plan, anciens: readonly Ecart[], ctx: Pick<Contexte, "aujourdhui" | "maintenant">): Dossier {
  let d = plan.dossier;
  const cles = new Set([...plan.repris, ...anciens.flatMap((e) => (e.type === "mois" ? [cleMois(e.annee, e.mois)] : []))]);
  for (const e of anciens) {
    const avant = e.type === "enfant" ? d.enfants.find((x) => x.id === e.enfant) : undefined;
    d = prendreAncien(d, e, ctx.maintenant);
    if (!avant || (e.type === "enfant" && e.champ === "prenom")) continue;
    // Seuls les mois tenus ici suivent le changement ; ceux de l'ancien outil sont déjà tels qu'il les avait.
    const changes = new Map(reporterEnfant(d.mois.filter((m) => !cles.has(cleMois(m.annee, m.mois))), { ...d, ...ctx }, avant).map((m) => [cleMois(m.annee, m.mois), m]));
    d = { ...d, mois: d.mois.map((m) => changes.get(cleMois(m.annee, m.mois)) ?? m) };
  }
  return d;
}

export interface LigneComparee { readonly mois: number; readonly ancien: Centimes; /** null : ce mois n'est pas ici après la reprise. */ readonly nouveau: Centimes | null }
export interface AnneeComparee { readonly annee: number; readonly declaree: boolean; readonly lignes: readonly LigneComparee[]; readonly ancien: Centimes; readonly nouveau: Centimes }
/** Abattement de chaque mois : celui que montrait l'ancien outil, et celui que montrera le logiciel. */
export function comparer(plan: Plan, final: Dossier, maintenant: string): AnneeComparee[] {
  const smic = bareme(final.smicAjoutes), ici = new Map(vivants(final.mois).map((m): [string, Mois] => [cleMois(m.annee, m.mois), m]));
  return plan.reprise.dossier.annees.map(({ annee }) => {
    const lignes = plan.reprise.compteRendu.mois.filter((m) => m.annee === annee).map((l): LigneComparee => {
      const m = ici.get(cleMois(annee, l.mois));
      return { mois: l.mois, ancien: l.abattementAncien, nouveau: m ? bilanMois(m, reglagesAnnee(final.annees, annee, maintenant), final.enfants, smic).abattement : null };
    });
    return { annee, declaree: estDeclaree(final.annees, annee), lignes, ancien: somme(lignes.map((l) => l.ancien)), nouveau: somme(lignes.flatMap((l) => (l.nouveau === null ? [] : [l.nouveau]))) };
  });
}
