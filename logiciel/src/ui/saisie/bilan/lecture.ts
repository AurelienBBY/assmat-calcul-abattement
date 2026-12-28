/** Ce que les étapes Salaire et Bilan lisent dans `src/core`. Aucun montant n'est calculé ici. */
import { bilanAnnee, bilanMois, heuresSupMois, smicsDeLAnnee, type Beneficiaire, type BilanMois, type HeuresSupMois } from "../../../core/bilan.ts";
import { bornesMois } from "../../../core/calendrier.ts";
import { enfantParId, moisVide } from "../../../core/contexte.ts";
import { cleMois } from "../../../core/modele.ts";
import { etapeMois, montantInhabituel, moisEnCours, nombreDeJours, pointsACompleter } from "../../../core/mois.ts";
import { smicAVerifier } from "../../../core/smic.ts";
import type { Centimes, DateIso } from "../../../core/types.ts";
import type { MoisBarre } from "../../composants/index.ts";
import { motsPonctuel } from "../../situations.ts";
import type { MoisOuvert } from "../ouvert.svelte.ts";

export const bilanDe = (o: MoisOuvert): BilanMois => bilanMois(o.mois, o.reglages, o.etat.dossier.enfants, o.bareme, o.etat.dossier.ficheEmployeur);
/** Comme dans le bilan de l'année : les jours à venir ne comptent pas encore. */
export const heuresDe = (o: MoisOuvert): HeuresSupMois => heuresSupMois(o.mois, o.mois.cloture ? null : o.ctx.aujourdhui);
export const enCours = (o: MoisOuvert): boolean => !o.verrou && moisEnCours(o.mois, o.ctx);
export const aVenir = (o: MoisOuvert): boolean => !o.verrou && bornesMois(o.annee, o.numero).premier > o.ctx.aujourdhui;
/** Montant encore susceptible de changer. Clôturer n'y change rien si le SMIC manque ou reste à vérifier. */
export function aRevoir(o: MoisOuvert): boolean {
  if (o.reglages.declaree) return false;
  if (smicDouteux(o) || bilanDe(o).smicManquant) return true;
  if (o.mois.cloture) return false;
  return nombreDeJours(pointsACompleter(o.mois, o.etat.dossier.enfants, o.ctx.aujourdhui)) > 0 || bilanDe(o).horairesIncomplets > 0 || (!enCours(o) && !o.mois.presencesValidees);
}
export const titreReste = (o: MoisOuvert): string => (aRevoir(o) || enCours(o) ? "Reste imposable provisoire" : "Reste imposable");
export const smicDouteux = (o: MoisOuvert): boolean => o.reglages.declaree ? false : smicAVerifier(o.reglages, o.bareme);
export const titreAbattement = (o: MoisOuvert): string => (aRevoir(o) ? "Abattement provisoire" : enCours(o) ? "Abattement prévu" : "Abattement");
export const inhabituel = (o: MoisOuvert, champ: "netImposable" | "indemnites"): Centimes | null => montantInhabituel(o.etat.dossier.mois, o.mois, champ, o.mois[champ]);

export interface PeriodeSmic { readonly du: DateIso; readonly au: DateIso; readonly smic: Centimes | null; readonly bilan: BilanMois }
/** Un élément par SMIC utilisé dans le mois, avec le bilan de ces seuls jours : chaque journée étant arrondie à part, leur somme est l'abattement du mois. */
export function periodesSmic(o: MoisOuvert): PeriodeSmic[] {
  const { premier, dernier } = bornesMois(o.annee, o.numero), l = smicsDeLAnnee(o.reglages, o.bareme).filter((s) => s.du <= dernier), mois = o.mois;
  return l.flatMap((s, i): PeriodeSmic[] => {
    const suivant = l[i + 1]?.du, dans = (d: DateIso): boolean => d >= s.du && (suivant === undefined || d < suivant), dates = Array.from({ length: Number(dernier.slice(8)) }, (_, k) => `${o.cle}-${String(k + 1).padStart(2, "0")}` as DateIso).filter(dans), au = dates[dates.length - 1];
    if (!au) return [];
    return [{ du: s.du > premier ? s.du : premier, au, smic: s.smic, bilan: bilanMois({ ...mois, jours: mois.jours.filter((j) => dans(j.date)) }, o.reglages, o.etat.dossier.enfants, o.bareme) }];
  });
}

export function nomDe(o: MoisOuvert, q: Beneficiaire): string {
  if (q.type === "relais") { const m = motsPonctuel(o.etat.dossier); return q.prenom ? `${q.prenom} (${m.court})` : `${m.titre} sans prénom`; }
  return enfantParId(o.etat.dossier.enfants, q.enfant)?.prenom || "Enfant sans prénom";
}

/** Les mois clôturés seulement : montant provisoire de l'année. */
export const anneeDe = (o: MoisOuvert) => bilanAnnee(o.etat.dossier.mois, o.reglages, o.ctx, o.bareme, true);
export function barreDe(o: MoisOuvert): MoisBarre[] {
  const ctx = o.ctx, ici = ctx.aujourdhui.slice(0, 7);
  return Array.from({ length: 12 }, (_, i): MoisBarre => {
    const m = o.etat.dossier.mois.find((x) => x.annee === o.annee && x.mois === i + 1 && x.supprimeLe === null) ?? moisVide(o.annee, i + 1, ""), e = etapeMois(m, ctx), cle = cleMois(o.annee, i + 1);
    if (e === "cloture" || e === "vide") return { etat: e };
    return { etat: cle < ici ? "a-completer" : cle === ici ? "en-cours" : "a-venir" };
  });
}
