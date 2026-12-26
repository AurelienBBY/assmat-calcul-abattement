/**
 * Le mois ouvert dans la page Saisie. Seul passage des écrans de saisie vers les données : les vues ne modifient jamais
 * le dossier elles-mêmes.
 */
import { donneesAccueil } from "../../core/accueil.ts";
import { ModificationRefusee, moisVide, reglagesAnnee, verrou, vivants, type CodeRefus, type Contexte, type Verrou } from "../../core/contexte.ts";
import { commence, etatSemaines, preremplir, type EtatSemaine } from "../../core/mois.ts";
import { bareme, type Bareme } from "../../core/smic.ts";
import { cleMois, type AbsencePrevue, type Annee, type Enfant, type Mois } from "../../core/modele.ts";
import type { DateIso } from "../../core/types.ts";
import type { CleEtape } from "../composants/index.ts";
import type { Etat } from "../etat.svelte.ts";

export const PHRASES: Record<CodeRefus, string> = {
  "annee-declaree": "Cette année est déclarée : elle ne peut plus être modifiée.",
  "mois-cloture": "Ce mois est clôturé. Le rouvrir pour le modifier.",
  "date-hors-du-mois": "Cette date n'est pas dans le mois affiché.",
  introuvable: "Cette saisie n'existe plus.",
  "trop-de-creneaux": "Trois horaires au plus dans la même journée.",
  "rtt-indisponible": "Les RTT ne sont pas activés pour cette année.",
  "rtt-hors-annee": "Les dates des RTT doivent être dans l'année.",
  "montant-negatif": "Un montant ne peut pas être négatif.",
  "dates-inversees": "La date de fin est avant la date de début.",
  "date-manquante": "Une date manque.",
  "jour-sans-accueil": "Ce jour est noté sans accueil. Le rétablir d'abord.",
  "jour-a-noter": "Rien n'est noté ce jour-là. Noter d'abord les présences.",
  "deja-note": "Cet enfant est déjà noté ce jour-là.",
  "enfant-avec-presences": "Cet enfant a des présences : indiquer plutôt son dernier jour d'accueil."
};

export type Modification = (mois: Mois, ctx: Contexte) => Mois;
export interface Ensemble { readonly mois?: readonly Mois[]; readonly absences?: readonly AbsencePrevue[]; readonly enfants?: readonly Enfant[]; readonly annees?: readonly Annee[] }

export class MoisOuvert {
  readonly etat: Etat;
  annee = $state(2000);
  numero = $state(1);
  etape = $state<CleEtape>("presences");
  /** Jour choisi, commun aux trois vues. */
  jour = $state<DateIso | null>(null);

  constructor(etat: Etat) { this.etat = etat; }

  get cle(): string { return cleMois(this.annee, this.numero); }
  get mois(): Mois { return this.#trouver(this.annee, this.numero) ?? moisVide(this.annee, this.numero, ""); }
  /** `aujourdhui` est à jour ; `maintenant` est relu à chaque accès. */
  get ctx(): Contexte { return this.etat.contexte; }
  get enfants(): readonly Enfant[] { return vivants(this.etat.dossier.enfants); }
  get reglages(): Annee { return reglagesAnnee(this.etat.dossier.annees, this.annee, ""); }
  get bareme(): Bareme { return bareme(this.etat.dossier.smicAjoutes); }
  get verrou(): Verrou | null { return verrou(this.mois, this.etat.dossier.annees); }
  get semaines(): readonly EtatSemaine[] { return etatSemaines(this.mois, this.ctx); }

  #trouver(annee: number, numero: number): Mois | null { return vivants(this.etat.dossier.mois).find((m) => m.annee === annee && m.mois === numero) ?? null; }

  /** Ouvre un mois. Le mois en cours et le suivant, encore vides, sont préremplis ; un mois passé ne l'est que sur demande (feuilleter ne crée rien). */
  ouvrir(annee: number, numero: number, etape: CleEtape = "presences", jour: DateIso | null = null): void {
    this.#choisi = true; this.annee = annee; this.numero = numero; this.etape = etape; this.jour = jour;
    const { aujourdhui } = this.ctx, [a, n] = [Number(aujourdhui.slice(0, 4)), Number(aujourdhui.slice(5, 7))], suivant = n === 12 ? cleMois(a + 1, 1) : cleMois(a, n + 1);
    if (!commence(this.mois) && this.enfants.length && this.cle >= aujourdhui.slice(0, 7) && this.cle <= suivant && !this.verrou) this.preremplir();
  }
  /** Les données ont été remplacées : le mois et le jour choisis n'ont plus de sens. */
  oublier(): void { this.#choisi = false; this.etape = "presences"; this.jour = null; }
  #choisi = false;
  /** Premier passage dans la page : le plus ancien mois à finir, sinon le mois en cours. */
  ouvrirParDefaut(): void {
    if (this.#choisi) return;
    const { aujourdhui } = this.ctx, m = donneesAccueil(this.etat.dossier.mois, this.ctx, this.bareme, this.etat.photos).moisAFinir[0];
    this.ouvrir(m?.annee ?? Number(aujourdhui.slice(0, 4)), m?.mois ?? Number(aujourdhui.slice(5, 7)));
  }
  preremplir(): void { this.changer((m, ctx) => preremplir(m, ctx)); }

  /**
   * Change le mois affiché et l'enregistre. Rend faux si la modification est refusée (la raison est affichée) ou ne change rien.
   * `annuler` : phrase affichée avec un bouton « Annuler », qui remet le mois d'avant tant que rien d'autre n'a changé.
   */
  changer(f: Modification, annuler?: string): boolean {
    const avant = this.mois, ctx = this.ctx;
    let apres: Mois;
    try { apres = f(avant, ctx); } catch (e) {
      if (!(e instanceof ModificationRefusee)) throw e;
      this.etat.message = { texte: PHRASES[e.code] }; return false;
    }
    if (apres === avant) return false;
    this.#ecrire({ mois: [apres] });
    if (annuler) this.#proposerAnnulation(annuler, { mois: [avant] });
    return true;
  }
  /** Plusieurs éléments à la fois (une absence et les mois qu'elle change), avec le même « Annuler ». */
  changerEnsemble(apres: Ensemble, annuler?: string): void {
    const d = this.etat.dossier, ctx = this.ctx;
    const avant: Ensemble = {
      mois: (apres.mois ?? []).map((m) => this.#trouver(m.annee, m.mois) ?? moisVide(m.annee, m.mois, ctx.maintenant)),
      absences: (apres.absences ?? []).map((a) => d.absences.find((x) => x.id === a.id) ?? { ...a, supprimeLe: ctx.maintenant }),
      enfants: (apres.enfants ?? []).map((e) => d.enfants.find((x) => x.id === e.id) ?? { ...e, supprimeLe: ctx.maintenant }),
      annees: (apres.annees ?? []).map((a) => reglagesAnnee(d.annees, a.annee, ctx.maintenant))
    };
    this.#ecrire(apres);
    if (annuler) this.#proposerAnnulation(annuler, avant);
  }
  #proposerAnnulation(texte: string, avant: Ensemble): void {
    const ecrit = this.etat.dossier;
    this.etat.message = { texte, action: { texte: "Annuler", faire: () => {
      const d = this.etat.dossier;
      if (d.mois !== ecrit.mois || d.absences !== ecrit.absences || d.enfants !== ecrit.enfants) { this.etat.message = { texte: "Une autre saisie a été faite depuis : à corriger à la main." }; return; }
      const maintenant = this.ctx.maintenant, dater = <T extends { modifieLe: string }>(l: readonly T[] | undefined): T[] => (l ?? []).map((x) => ({ ...x, modifieLe: maintenant }));
      this.#ecrire({ mois: dater(avant.mois), absences: dater(avant.absences), enfants: dater(avant.enfants), annees: dater(avant.annees) });
      this.etat.message = { texte: "Annulé." };
    } } };
  }
  #ecrire(e: Ensemble): void {
    const d = this.etat.dossier, poser = <T>(l: readonly T[], n: readonly T[] | undefined, id: (x: T) => string | number): T[] => { const neufs = new Map((n ?? []).map((x) => [id(x), x])); return [...l.map((x) => { const y = neufs.get(id(x)); neufs.delete(id(x)); return y ?? x; }), ...neufs.values()]; };
    const mois = poser(d.mois, e.mois, (m) => cleMois(m.annee, m.mois)).sort((a, b) => a.annee - b.annee || a.mois - b.mois), annees = poser(d.annees, e.annees, (a) => a.annee).sort((a, b) => a.annee - b.annee);
    // Un « Annuler » plus ancien ne s'applique plus.
    if (this.etat.message?.action) this.etat.message = null;
    void this.etat.enregistrer({ ...d, mois, annees, absences: poser(d.absences, e.absences, (a) => a.id), enfants: poser(d.enfants, e.enfants, (x) => x.id) }, (s) => s.ecrireEnsemble(e));
  }
}
