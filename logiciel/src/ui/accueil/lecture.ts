/** L'accueil : une seule tâche, une phrase, des points. Tout vient de `src/core` ; ici, seulement le choix des mots. */
import type { Accueil, MoisAFinir } from "../../core/accueil.ts";
import { estDeclaree, vivants } from "../../core/contexte.ts";
import { cleMois } from "../../core/modele.ts";
import { commence } from "../../core/mois.ts";
import { smicAVerifier } from "../../core/smic.ts";
import type { CleEtape } from "../composants/index.ts";
import type { Etat } from "../etat.svelte.ts";
import { majuscule, moisAnnee, nomMois, pluriel } from "../formats.ts";
import { anneeEnCours, anneesPresentes, bareme, lignes, listeMois, moisDe, reglages } from "../annees/lecture.ts";

/** Années passées, commencées, pas déclarées, dont des mois n'ont aucune saisie : ni attendue ni entre deux mois : `donneesAccueil` ne les signale pas. */
export function anneesATrous(etat: Etat): { readonly annee: number; readonly mois: number[] }[] {
  return anneesPresentes(etat).filter((x) => x < anneeEnCours(etat) && !estDeclaree(etat.dossier.annees, x)).map((annee) => ({ annee, mois: lignes(etat, annee).filter((x) => x.vide && !x.oublie).map((x) => x.n) })).filter((x) => x.mois.length > 0 && x.mois.length < 12);
}

export interface EtapeTache { readonly cle: CleEtape; readonly nom: string; readonly detail: string; readonly faite: boolean }
export function etapesDe(m: MoisAFinir): EtapeTache[] {
  const vide = m.vide && !m.presencesValidees, montants = Number(!m.netImposableSaisi) + Number(!m.indemnitesSaisies);
  return [
    { cle: "presences", nom: "Présences", faite: m.presencesValidees, detail: m.presencesValidees ? "validées" : vide ? "rien n'est noté" : m.joursACompleter ? `${pluriel(m.joursACompleter, "jour")} à compléter` : m.semainesRelues ? `${pluriel(m.semainesRelues, "semaine relue", "semaines relues")} sur ${m.semaines}` : "à relire" },
    { cle: "salaire", nom: "Salaire", faite: !montants, detail: !montants ? "saisi" : montants === 2 ? "deux montants à saisir" : m.netImposableSaisi ? "indemnités à saisir" : "net imposable à saisir" },
    { cle: "bilan", nom: "Bilan", faite: false, detail: "mois à clôturer" }
  ];
}

export type Tache =
  | { readonly type: "mois"; readonly mois: MoisAFinir; readonly etapes: readonly EtapeTache[] }
  | { readonly type: "declarer" | "completer" | "verifier"; readonly annee: number }
  | { readonly type: "enfants" }
  /** Rien à faire : le prochain mois à saisir. */
  | { readonly type: "rien"; readonly prochain: number };
export function tacheDe(etat: Etat, a: Accueil): Tache {
  const premier = a.moisAFinir[0];
  if (premier) return { type: "mois", mois: premier, etapes: etapesDe(premier) };
  if (a.anneeADeclarer !== null) return { type: "declarer", annee: a.anneeADeclarer };
  if (a.anneeAVerifier !== null) return { type: "verifier", annee: a.anneeAVerifier };
  // L'année dernière seulement : une année plus ancienne reste un simple point à traiter.
  const trou = anneesATrous(etat).find((x) => x.annee === anneeEnCours(etat) - 1); if (trou) return { type: "completer", annee: trou.annee };
  if (!vivants(etat.dossier.enfants).length && !vivants(etat.dossier.mois).some(commence)) return { type: "enfants" };
  const an = anneeEnCours(etat), n = Number(etat.contexte.aujourdhui.slice(5, 7));
  return { type: "rien", prochain: moisDe(etat, an, n).cloture ? (n % 12) + 1 : n };
}

/** Tirée de l'avancement réel, jamais au hasard. */
export function phraseDe(t: Tache, a: Accueil, points: number): string {
  if (t.type === "mois") {
    if (a.moisAFinir.length > 1) return `${a.moisAFinir.length} mois à terminer, un à la fois.`;
    return a.resume.annee === t.mois.annee && a.resume.clotures.length === 11 ? `Plus que ${nomMois(t.mois.mois)}, et l'année ${t.mois.annee} sera complète.` : "Il reste un seul mois à terminer.";
  }
  if (t.type === "declarer") return "Le plus long est fait.";
  if (t.type === "verifier") return "Les 12 mois sont clôturés.";
  if (t.type === "completer") return "Tous les mois commencés sont clôturés.";
  return t.type === "enfants" ? "Première étape : les enfants accueillis." : points ? "Aucun mois à terminer." : "Rien à faire pour le moment.";
}

export interface PointAffiche { readonly cle: string; readonly titre: string; readonly detail: string; readonly bouton: string; readonly aller: () => void }
const MOIS_MAX = 3, FICHES_MAX = 2;
/** `aFaire` compte pour la déclaration ; `facultatifs` jamais. */
export function pointsDe(etat: Etat, a: Accueil, tache: Tache): { readonly aFaire: PointAffiche[]; readonly facultatifs: PointAffiche[] } {
  const aFaire: PointAffiche[] = [], facultatifs: PointAffiche[] = [], nom = (x: { annee: number; mois: number }): string => majuscule(moisAnnee(x.annee, x.mois));
  const aFinir = a.points.filter((p) => p.type === "mois-a-finir"), fiches = a.points.filter((p) => p.type === "fiche-manquante"), vides = new Set(a.moisAFinir.filter((m) => m.vide).map((m) => cleMois(m.annee, m.mois)));
  for (const p of aFinir.slice(0, MOIS_MAX)) aFaire.push({ cle: cleMois(p.annee, p.mois), titre: nom(p), detail: vides.has(cleMois(p.annee, p.mois)) ? "Rien n'est noté" : "Mois pas encore clôturé", bouton: "Reprendre", aller: () => etat.versMois(p.annee, p.mois) });
  const suivant = aFinir[MOIS_MAX], dernier = aFinir[aFinir.length - 1], n = aFinir.length - MOIS_MAX;
  if (suivant && dernier) aFaire.push({ cle: "autres-mois", titre: n > 1 ? `${n} autres mois` : nom(suivant), detail: n > 1 ? `Jusqu'à ${moisAnnee(dernier.annee, dernier.mois)}` : "Mois pas encore clôturé", bouton: "Voir", aller: () => etat.versAnnee(suivant.annee) });
  if (a.anneeAVerifier !== null && tache.type !== "verifier") { const x = a.anneeAVerifier; aFaire.push({ cle: `verifier-${x}`, titre: `Année ${x} à vérifier`, detail: "12 mois clôturés, un point à revoir avant de déclarer", bouton: "Voir", aller: () => etat.versAnnee(x, "declaration") }); }
  for (const x of anneesATrous(etat)) if (!(tache.type === "completer" && tache.annee === x.annee)) aFaire.push({ cle: `trous-${x.annee}`, titre: `Année ${x.annee} incomplète`, detail: `Aucune saisie : ${listeMois(x.mois)}`, bouton: "Voir", aller: () => etat.versAnnee(x.annee, "declaration") });
  // L'année du résumé et celle qui commence : son SMIC de janvier n'est pas encore dans le logiciel.
  const b = bareme(etat), an = anneeEnCours(etat), manquant = a.resume.smicManquant ? [a.resume.annee] : [];
  for (const x of new Set([...manquant, ...(a.resume.smicAVerifier ? [a.resume.annee] : []), ...(smicAVerifier(reglages(etat, an), b) && !estDeclaree(etat.dossier.annees, an) ? [an] : [])]))
    aFaire.push({ cle: `smic-${x}`, titre: `SMIC ${x} ${manquant.includes(x) ? "à ajouter" : "à vérifier"}`, detail: manquant.includes(x) ? "Il manque : l'abattement n'est pas calculé" : "Le dernier montant connu sert en attendant", bouton: "Vérifier", aller: () => etat.versParametres("smic") });
  if (a.resume.repasAVerifier) { const x = a.resume.annee; aFaire.push({ cle: `repas-${x}`, titre: `Forfait repas ${x} à vérifier`, detail: "Le dernier forfait connu sert en attendant", bouton: "Vérifier", aller: () => etat.versParametres("repas") }); }
  const manque = [etat.dossier.prenom ? "" : "Prénom", etat.dossier.nom ? "" : "Nom", etat.dossier.employeur ? "" : "Employeur"].filter(Boolean);
  if (manque.length) facultatifs.push({ cle: "identite", titre: majuscule(manque.join(" et ").toLowerCase()), detail: "Pour les documents imprimés", bouton: "Indiquer", aller: () => etat.versParametres("personne") });
  // Les plus récentes d'abord : ce sont les plus faciles à retrouver.
  const recentes = [...fiches].reverse(), autres = recentes[FICHES_MAX];
  for (const p of recentes.slice(0, autres && recentes.length === FICHES_MAX + 1 ? FICHES_MAX + 1 : FICHES_MAX)) facultatifs.push({ cle: `fiche-${cleMois(p.annee, p.mois)}`, titre: nom(p), detail: `Photo de la fiche de présence${p.faces.length === 1 ? `, ${p.faces[0]}` : ""}`, bouton: "Ajouter", aller: () => etat.versAnnee(p.annee, "justificatifs") });
  if (autres && recentes.length > FICHES_MAX + 1) facultatifs.push({ cle: "autres-fiches", titre: `${recentes.length - FICHES_MAX} autres mois`, detail: "Photo de la fiche de présence", bouton: "Voir", aller: () => etat.versAnnee(autres.annee, "justificatifs") });
  return { aFaire, facultatifs };
}
