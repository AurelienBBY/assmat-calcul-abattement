/** Ce que la page Années et l'accueil lisent dans `src/core`. Aucun montant n'est calculé ici. */
import { donneesAccueil, moisOublies } from "../../core/accueil.ts";
import { bilanAnnee, bilanMois, estPrete, heuresSupMois, manqueAuBilan, type Beneficiaire, type BilanAnnee, type BilanMois, type ManqueAnnee } from "../../core/bilan.ts";
import { enfantParId, moisVide, reglagesAnnee, vivants } from "../../core/contexte.ts";
import { cleMois, type Annee, type Mois } from "../../core/modele.ts";
import { cloturer, commence, etapeMois, saisirSalaire, validerPresences, type EtapeMois } from "../../core/mois.ts";
import { bareme as baremeDe, type Bareme } from "../../core/smic.ts";
import { centimes } from "../../core/types.ts";
import { BORNES } from "../../stockage/contrat.ts";
import type { CleEtape, EtatEtiquette, MoisBarre } from "../composants/index.ts";
import type { Etat } from "../etat.svelte.ts";
import { nomMois } from "../formats.ts";
import { motsPonctuel } from "../situations.ts";

export const DOUZE = Array.from({ length: 12 }, (_, i) => i + 1);
export const anneeEnCours = (etat: Etat): number => Number(etat.contexte.aujourdhui.slice(0, 4));
export const bareme = (etat: Etat): Bareme => baremeDe(etat.dossier.smicAjoutes);
export const reglages = (etat: Etat, annee: number): Annee => reglagesAnnee(etat.dossier.annees, annee, "");
export const accueilDe = (etat: Etat) => donneesAccueil(etat.dossier.mois, etat.contexte, bareme(etat), etat.photos);

/** `clos` : seulement les mois clôturés, montant provisoire d'une année pas finie. */
export const bilanDe = (etat: Etat, annee: number, clos: boolean): BilanAnnee => bilanAnnee(etat.dossier.mois, reglages(etat, annee), etat.contexte, bareme(etat), clos);
export const manque = (etat: Etat, annee: number): ManqueAnnee[] => (reglages(etat, annee).declaree ? [] : manqueAuBilan(bilanDe(etat, annee, false)));

// --- Les années
/** Années qui contiennent une saisie ou une déclaration, et l'année en cours, de la plus récente à la plus ancienne. */
export function anneesPresentes(etat: Etat): number[] {
  const l = [...vivants(etat.dossier.mois).filter((m) => commence(m) || m.cloture).map((m) => m.annee), ...vivants(etat.dossier.annees).filter((a) => a.declaree).map((a) => a.annee), anneeEnCours(etat)];
  return [...new Set(l)].sort((a, b) => b - a);
}
/** De la plus récente à `BORNES.annee`, sans trou : `reste` dit s'il en existe de plus anciennes. */
export function anneesJusqua(etat: Etat, enPlus: number): { readonly annees: number[]; readonly reste: boolean } {
  const l = anneesPresentes(etat), haut = l[0] ?? anneeEnCours(etat), bas = Math.max(BORNES.annee[0], (l[l.length - 1] ?? haut) - enPlus);
  return { annees: Array.from({ length: haut - bas + 1 }, (_, i) => haut - i), reste: bas > BORNES.annee[0] };
}
/** La plus utile en arrivant : à déclarer, sinon celle du plus ancien mois à finir, sinon à vérifier, sinon l'année en cours. */
export function anneeUtile(etat: Etat): number { const a = accueilDe(etat); return a.anneeADeclarer ?? a.moisAFinir[0]?.annee ?? a.anneeAVerifier ?? anneeEnCours(etat); }

export function etatAnnee(etat: Etat, b: BilanAnnee): { readonly etat: EtatEtiquette; readonly texte?: string } {
  if (b.declaree) return { etat: "declare" };
  if (b.annee >= anneeEnCours(etat)) return { etat: b.annee > anneeEnCours(etat) ? "a-venir" : "en-cours" };
  if (b.clotures.length === 12) return estPrete(b) ? { etat: "a-cloturer", texte: "À déclarer" } : { etat: "a-completer", texte: "À vérifier" };
  return { etat: b.mois.length ? "a-completer" : "vide" };
}

// --- Les mois
export const moisDe = (etat: Etat, annee: number, n: number): Mois => vivants(etat.dossier.mois).find((m) => m.annee === annee && m.mois === n) ?? moisVide(annee, n, "");
export interface LigneMois {
  readonly n: number;
  readonly etape: EtapeMois;
  /** Rien n'est saisi. */
  readonly vide: boolean;
  /** Vide, alors qu'il fait partie des mois à terminer. */
  readonly oublie: boolean;
  readonly temps: "passe" | "present" | "futur";
  readonly bilan: BilanMois;
  readonly heuresSup: number;
}
export function lignes(etat: Etat, annee: number): LigneMois[] {
  const ctx = etat.contexte, ici = ctx.aujourdhui.slice(0, 7), r = reglages(etat, annee), b = bareme(etat), oublies = new Set(moisOublies(etat.dossier.mois, ctx).map((m) => cleMois(m.annee, m.mois)));
  return DOUZE.map((n) => {
    const m = moisDe(etat, annee, n), cle = cleMois(annee, n);
    return { n, etape: etapeMois(m, ctx), vide: !commence(m) && !m.cloture, oublie: oublies.has(cle), temps: cle < ici ? "passe" : cle === ici ? "present" : "futur", bilan: bilanMois(m, r, etat.dossier.enfants, b, etat.dossier.ficheEmployeur), heuresSup: heuresSupMois(m, m.cloture ? null : ctx.aujourdhui).duesMinutes };
  });
}
export function etiquette(l: LigneMois): { readonly etat: EtatEtiquette; readonly texte?: string } {
  if (l.etape === "cloture") return { etat: "cloture" };
  if (l.temps === "futur") return { etat: "a-venir" };
  if (l.vide) return l.oublie ? { etat: "a-completer", texte: "À remplir" } : { etat: "vide", texte: "Aucune saisie" };
  if (l.temps === "present") return { etat: "en-cours" };
  return l.etape === "a-cloturer" ? { etat: "a-cloturer" } : { etat: "a-completer", texte: l.etape === "salaire" ? "Salaire à saisir" : "Présences à valider" };
}
export const barre = (l: readonly LigneMois[]): MoisBarre[] => l.map((x) => ({ etat: x.etape === "cloture" ? "cloture" : x.temps === "futur" ? "a-venir" : x.temps === "present" ? "en-cours" : x.vide && !x.oublie ? "vide" : "a-completer" }));
/** L'étape de la saisie où se trouve la prochaine chose à faire. */
export const etapeUtile = (e: EtapeMois): CleEtape => (e === "salaire" ? "salaire" : e === "a-cloturer" || e === "cloture" ? "bilan" : "presences");

/**
 * Mois passés où personne n'était attendu et où rien n'est saisi (début d'activité en cours d'année). Les règles demandent
 * douze mois clôturés : chacun passe par les mêmes contrôles qu'à la main, avec 0 € reçu.
 */
export function moisSansActivite(etat: Etat, annee: number): Mois[] {
  const ctx = etat.contexte, ici = ctx.aujourdhui.slice(0, 7);
  return DOUZE.filter((n) => cleMois(annee, n) < ici).flatMap((n) => {
    const m = moisDe(etat, annee, n); if (commence(m) || m.cloture) return [];
    const v = validerPresences(m, ctx); if (v.etat === "refuse") return [];
    const c = cloturer(saisirSalaire(v.mois, ctx, { netImposable: centimes(0), indemnites: centimes(0) }), ctx);
    return c.etat === "cloture" ? [c.mois] : [];
  });
}

export function nomDe(etat: Etat, q: Beneficiaire): string {
  if (q.type === "relais") { const m = motsPonctuel(etat.dossier); return q.prenom ? `${q.prenom} (${m.court})` : `${m.titre} sans prénom`; }
  return enfantParId(etat.dossier.enfants, q.enfant)?.prenom || "Enfant sans prénom";
}
/** « janvier », « janvier et mars », « janvier à août », « janvier, mars à mai et août » */
export function listeMois(l: readonly number[]): string {
  const suites: number[][] = [];
  for (const n of l) { const s = suites[suites.length - 1]; if (s && s[s.length - 1] === n - 1) s.push(n); else suites.push([n]); }
  const mots = suites.flatMap((s) => (s.length > 2 ? [`${nomMois(s[0] ?? 1)} à ${nomMois(s[s.length - 1] ?? 1)}`] : s.map(nomMois)));
  return mots.length > 1 ? `${mots.slice(0, -1).join(", ")} et ${mots[mots.length - 1]}` : mots[0] ?? "";
}
/** Montant de la déclaration : « 24 332 € ». */
export const euros = (n: number): string => `${nombre(n)}\u00a0€`;
export const nombre = (n: number): string => String(n).replace(/\B(?=(\d{3})+$)/g, "\u202f");
