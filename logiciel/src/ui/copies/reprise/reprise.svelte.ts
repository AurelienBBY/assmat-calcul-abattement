/** Déroulé de la reprise de l'ancien outil. Rien n'est écrit avant `enregistrer`. */
import { FichierNonReconnu, type Avertissement } from "../../../bascule/ancien-outil.ts";
import { trier, type FichierChoisi, type Tri } from "../../../bascule/fichiers.ts";
import type { Ecart } from "../../../bascule/fusion.ts";
import { classerPhotos, clePhoto, decoderPhotos, lieuPhoto, photosManquantes, photosVues, SANS_PHOTO, type EcartPhoto, type LieuPhoto, type PhotoAncienne, type TriPhotos } from "../../../bascule/photos.ts";
import { anneesADemander, appliquer, comparer, planifier, sansDouteDeclaree, type AnneeComparee, type Plan } from "../../../bascule/plan.ts";
import { estDeclaree, vivants } from "../../../core/contexte.ts";
import type { Dossier } from "../../../core/modele.ts";
import type { DossierAncien } from "../../../stockage/copies.ts";
import { ErreurStockage, type PhotoReprise } from "../../../stockage/contrat.ts";
import type { Etat } from "../../etat.svelte.ts";
import { PhotoRefusee, preparer } from "../../saisie/fiche/photo.ts";
import { lirePhoto, lireStockage, phraseErreur, toutEcrire } from "../outils.ts";

export type EtapeReprise = "fichiers" | "photos" | "declarees" | "ecarts" | "comparaison" | "resultat";
/** Un fichier de photos d'une année pleine pèse une dizaine de mégaoctets. */
const FICHIER_MAX = 300 * 1024 * 1024;
const VIDE: Tri = trier([]);
/** Première année proposée : l'ancien outil ne connaît pas de SMIC avant. */
const PREMIERE_ANNEE = 2023;
/** « sans » : il y en a dans l'ancien outil, mais elles ne sont pas dans les fichiers et la reprise se fait sans elles. */
export type ReponsePhotos = "aucune" | "sans" | "chercher";
export interface Resultat { readonly mois: number; readonly photos: number; readonly echecs: readonly string[]; /** Ce que le logiciel contient pour chaque année des fichiers. */ readonly annees: readonly { readonly annee: number; readonly mois: number; readonly photos: number }[] }

export class RepriseEnCours {
  readonly #etat: Etat;
  etape = $state<EtapeReprise>("fichiers");
  tri = $state.raw<Tri>(VIDE);
  /** Aide « Où trouver ces fichiers ? » dépliée. */
  aide = $state(false);
  /** Dossier préparé pour l'ancien outil. */
  prepare = $state.raw<DossierAncien | null>(null);
  // Gardés quand la fenêtre se ferme : la marche à suivre passe par l'ancien outil, et une reprise en suit souvent une autre.
  premiereAnnee = $state(PREMIERE_ANNEE);
  /** Première année du dernier dossier préparé. */
  premiereDemandee = $state<number | null>(null);
  /** Réponses à « Et les photos ? », par année : redites à la vérification et à la fin. */
  reponsesPhotos = $state.raw<ReadonlyMap<number, ReponsePhotos>>(new Map());
  /** Fois où des fichiers encore vides ont été choisis. */
  #refus = $state(0);
  /** L'aide vient d'être demandée : à amener à l'écran. */
  versAide = false;
  /** Photos annoncées par une reprise interrompue. */
  manquantes = $state(0);
  /** Trop lourds ou illisibles : montrés avec les autres. */
  illisibles = $state.raw<readonly { readonly nom: string; readonly raison: string }[]>([]);
  declarees = $state.raw<ReadonlySet<number>>(new Set());
  plan = $state.raw<Plan | null>(null);
  photos = $state.raw<TriPhotos>(SANS_PHOTO);
  avertissementsPhotos = $state.raw<readonly Avertissement[]>([]);
  /** Écarts et photos pour lesquels l'ancien outil est choisi ; par défaut, ce qui est ici reste. */
  anciens = $state.raw<ReadonlySet<Ecart | EcartPhoto>>(new Set());
  travail = $state("");
  erreur = $state("");
  resultat = $state.raw<Resultat | null>(null);
  /** Photos déjà contrôlées : revenir une étape en arrière ne les relit pas. */
  #pretes: { readonly de: Tri["photos"]; readonly bonnes: readonly PhotoAncienne[]; readonly refus: readonly Avertissement[] } | null = null;
  #fichiers: readonly FichierChoisi[] = [];
  /** Dossier sur lequel le plan s'appuie : s'il a changé entre-temps, le plan est refait. */
  #vu: Dossier | null = null;
  #vues: readonly PhotoReprise[] = [];
  /** Augmente à chaque abandon : un contrôle plus ancien ne montre plus rien. */
  #tour = 0;

  constructor(etat: Etat) { this.#etat = etat; }

  get aDemander(): number[] { return anneesADemander(this.tri.annees, this.#etat.dossier); }
  /** Pourquoi « Continuer » ne sert encore à rien ; vide si l'on peut continuer. */
  get empechement(): string {
    const l = this.tri.enAttente;
    if (l.length) return `L'ancien outil n'a pas encore écrit ${l.length > 1 ? "les années" : "l'année"} ${l.join(", ")}. Sans cela, des mois et des photos manqueraient. Dans l'ancien outil, faire « Reprendre une copie (fichier) » en prenant tous les fichiers du dossier. Ensuite, choisir de nouveau tous les fichiers ici.${this.#refus > 1 ? " Si cela recommence : ce n'est pas le dossier utilisé par l'ancien outil, ou la pastille affiche « Réactiver la copie »." : ""}`;
    return this.tri.copies.length || this.tri.photos.length ? "" : "Le bouton « Continuer » sera disponible une fois les fichiers choisis.";
  }
  /** Années sans fichier de photos qui ont reçu cette réponse. */
  sansPhotos(reponse: ReponsePhotos): number[] { return this.tri.sansPhotos.filter((a) => this.reponsesPhotos.get(a) === reponse); }
  get photosARepondre(): boolean { return this.tri.sansPhotos.some((a) => !this.reponsesPhotos.has(a)); }
  repondrePhotos(annee: number, reponse: ReponsePhotos): void { this.reponsesPhotos = new Map(this.reponsesPhotos).set(annee, reponse); }
  /** La plus ancienne année connue (fichiers, dossier préparé, saisies d'ici), si elle précède `premiere`. */
  avant(premiere: number | null): number | null {
    const a = Math.min(...this.tri.annees.map((x) => x.annee), ...(this.prepare?.dejaLa ?? []), ...vivants(this.#etat.dossier.mois).map((m) => m.annee));
    return premiere !== null && a < premiere ? a : null;
  }
  /** Une année déclarée ici ne bouge plus, ses photos non plus. */
  figee(annee: number): boolean { return estDeclaree(this.#etat.dossier.annees, annee); }
  get photosAChoisir(): readonly EcartPhoto[] { return this.photos.aDecider; }
  get ecarts(): readonly Ecart[] { return this.plan?.ecarts ?? []; }
  readonly final: Dossier = $derived.by(() => (this.plan ? appliquer(this.plan, this.ecarts.filter((e) => this.anciens.has(e)), this.#etat.contexte) : this.#etat.dossier));
  readonly comparaison: readonly AnneeComparee[] = $derived.by(() => (this.plan ? comparer(this.plan, this.final, this.#etat.contexte.maintenant) : []));
  get avertissements(): readonly Avertissement[] { return [...this.tri.ecartes, ...this.illisibles.map((f) => ({ ou: f.nom, message: `Fichier non repris. ${f.raison}` })), ...(this.plan?.avertissements ?? []), ...this.avertissementsPhotos]; }
  get photosAPrendre(): readonly PhotoAncienne[] { return [...this.photos.aAjouter, ...this.photosAChoisir.flatMap((e) => (e.photo && this.anciens.has(e) ? [e.photo] : []))]; }
  get photosASupprimer(): readonly EcartPhoto[] { return this.photosAChoisir.filter((e) => !e.photo && this.anciens.has(e)); }
  get moisRepris(): number { return (this.plan?.repris.length ?? 0) + this.ecarts.filter((e) => e.type === "mois" && this.anciens.has(e)).length; }
  /** Rien à confirmer. Un écart où l'on garde ce qui est ici se confirme : la réponse est retenue pour la fois suivante. */
  get rienDeNouveau(): boolean { const p = this.plan; return !this.photos.aAjouter.length && !this.photosAChoisir.length && (!p || (!p.repris.length && !p.ecarts.length && !p.remplaceExemple && p.dossier.enfants.length === this.#etat.dossier.enfants.length && p.dossier.annees.length === this.#etat.dossier.annees.length)); }

  recommencer(): void {
    this.#tour++; this.#fichiers = []; this.#pretes = null; this.#vu = null;
    this.etape = "fichiers"; this.tri = VIDE; this.illisibles = []; this.declarees = new Set(); this.plan = null; this.photos = SANS_PHOTO; this.avertissementsPhotos = []; this.anciens = new Set(); this.travail = ""; this.erreur = ""; this.resultat = null; this.aide = false; this.prepare = null; this.manquantes = 0;
  }

  /** À l'ouverture : une reprise précédente a pu s'arrêter au milieu des photos. */
  async commencer(): Promise<void> {
    const tour = this.#tour;
    try { const n = photosManquantes(await lireStockage(this.#etat, (s) => s.lirePhotosReprises())).length; if (tour === this.#tour) this.manquantes = n; } catch { /* la lecture échouera de nouveau au contrôle, et sera dite */ }
  }

  // --- Fichiers
  /** Pose dans le dossier de copie les fichiers qui demandent à l'ancien outil d'y écrire toutes ses années et ses photos. */
  async preparer(): Promise<void> {
    const c = this.#etat.copies, an = this.#etat.instant.getFullYear(); if (!c || this.travail) return;
    this.erreur = ""; this.prepare = null; this.travail = "Préparation du dossier…";
    const premiere = this.premiereAnnee;
    try { const r = await c.preparerDossierAncien(Array.from({ length: Math.max(1, an + 2 - this.premiereAnnee) }, (_, i) => an + 1 - i)); if (r) { this.prepare = r; if (!r.aRetirer.length && !r.aTelecharger.length) this.premiereDemandee = premiere; } } catch (e) { this.erreur = phraseErreur(e); }
    this.travail = "";
  }
  async ajouter(liste: readonly File[]): Promise<void> {
    if (this.travail || !liste.length) return;
    const tour = this.#tour, neufs: FichierChoisi[] = [], rates: { nom: string; raison: string }[] = [];
    this.erreur = ""; this.travail = "Lecture des fichiers…";
    for (const f of liste) {
      if (f.size > FICHIER_MAX) { rates.push({ nom: f.name, raison: "Fichier trop lourd pour être une copie de l'ancien outil." }); continue; }
      try { neufs.push({ nom: f.name, texte: await f.text() }); } catch { rates.push({ nom: f.name, raison: "Fichier illisible : le copier sur l'ordinateur, puis recommencer." }); }
    }
    if (tour !== this.#tour) return;
    // Un fichier vide de demande, choisi trop tôt, laisse la place au vrai du même nom.
    const remplies = new Set(this.tri.fichiers.flatMap((f) => (f.genre === "attente" ? [f.nom] : [])));
    // Choisi une seconde fois : le même fichier ne compte qu'une fois.
    this.#garder([...this.#fichiers, ...neufs.filter((n) => !this.#fichiers.some((f) => f.nom === n.nom && f.texte === n.texte))].filter((f, i, l) => !(remplies.has(f.nom) && l.some((x, j) => j > i && x.nom === f.nom))));
    this.illisibles = rates; this.travail = "";
    if (!this.tri.enAttente.length) this.#refus = 0; else if (trier(neufs).enAttente.length) this.#refus++;
  }
  retirer(rang: number): void { this.#garder(this.#fichiers.filter((_, i) => i !== rang)); }
  #garder(fichiers: readonly FichierChoisi[]): void {
    this.#fichiers = fichiers; this.tri = trier(fichiers); this.plan = null; this.erreur = "";
    const { aujourdhui } = this.#etat.contexte;
    this.declarees = new Set(this.aDemander.filter((a) => sansDouteDeclaree(a, aujourdhui)));
  }
  declarer(annee: number, oui: boolean): void { const n = new Set(this.declarees); if (oui) n.add(annee); else n.delete(annee); this.declarees = n; }
  choisir(x: Ecart | EcartPhoto, ancien: boolean): void { const n = new Set(this.anciens); if (ancien) n.add(x); else n.delete(x); this.anciens = n; }
  toutChoisir(ancien: boolean): void { this.anciens = new Set(ancien ? [...this.ecarts.filter((e) => !(e.type === "mois" && e.raison === "annee-declaree")), ...this.photosAChoisir] : []); }

  // --- Étapes
  async suivante(): Promise<void> {
    if (this.travail || (this.etape === "fichiers" && this.empechement)) return;
    if (this.etape === "fichiers" && this.photosARepondre) this.etape = "photos";
    else if (this.etape === "photos" && this.photosARepondre) return;
    else if (this.etape === "photos" && this.sansPhotos("chercher").length) {
      // Au retour, la question se pose de nouveau.
      this.reponsesPhotos = new Map([...this.reponsesPhotos].filter(([, x]) => x !== "chercher"));
      this.versAide = true; this.aide = true; this.etape = "fichiers";
    }
    else if (this.etape === "fichiers" || this.etape === "photos") { if (this.aDemander.length) this.etape = "declarees"; else await this.#controler(); }
    else if (this.etape === "declarees") await this.#controler();
    else if (this.etape === "ecarts") this.etape = "comparaison";
  }
  precedente(): void {
    if (this.travail) return;
    this.erreur = "";
    const avecEcarts = this.ecarts.length > 0 || this.photosAChoisir.length > 0;
    if (this.etape === "comparaison" && avecEcarts) this.etape = "ecarts";
    else if ((this.etape === "comparaison" || this.etape === "ecarts") && this.aDemander.length) this.etape = "declarees";
    // Une réponse retenue d'une reprise précédente doit pouvoir être changée.
    else this.etape = this.etape !== "photos" && this.tri.sansPhotos.length ? "photos" : "fichiers";
  }
  async #controler(): Promise<void> {
    const etat = this.#etat, tour = this.#tour, depasse = (): boolean => tour !== this.#tour;
    this.erreur = ""; this.travail = "Contrôle des données…";
    try {
      await toutEcrire(etat);
      const ici = etat.dossier, [base, vues] = await lireStockage(etat, async (s) => [await s.lireBaseReprise(), await s.lirePhotosReprises()] as const);
      const plan = this.tri.copies.length ? planifier(this.tri.copies, ici, base, [...this.declarees], etat.contexte.maintenant) : null;
      const { bonnes, refus } = this.#pretes?.de === this.tri.photos ? this.#pretes : await this.#preparerPhotos(depasse);
      if (depasse()) return;
      const tri = await classerPhotos(bonnes, this.tri.supprimees, plan?.remplaceExemple ? [] : etat.photos, vues, (a) => this.figee(a), (p) => lirePhoto(etat, p));
      if (depasse()) return;
      this.plan = plan; this.photos = tri; this.avertissementsPhotos = refus; this.anciens = new Set(); this.#vu = ici; this.#vues = vues;
      this.etape = this.ecarts.length || this.photosAChoisir.length ? "ecarts" : "comparaison";
    } catch (e) {
      if (depasse()) return;
      if (!(e instanceof FichierNonReconnu) && !(e instanceof ErreurStockage)) throw e;
      this.erreur = e instanceof FichierNonReconnu ? e.message : phraseErreur(e); this.etape = "fichiers";
    } finally { if (!depasse()) this.travail = ""; }
  }

  /** Chaque photo est vraiment ouverte : une image coupée ou d'un format inconnu est dite, pas gardée. */
  async #preparerPhotos(depasse: () => boolean): Promise<{ readonly bonnes: readonly PhotoAncienne[]; readonly refus: readonly Avertissement[] }> {
    const de = this.tri.photos, { photos, avertissements } = decoderPhotos(de, this.#etat.contexte.maintenant), bonnes: PhotoAncienne[] = [], refus = [...avertissements];
    for (const [i, p] of photos.entries()) {
      if (depasse()) break;
      this.travail = `Contrôle des photos : ${i + 1} sur ${photos.length}`;
      try { bonnes.push({ ...p, contenu: await preparer(new Blob([p.contenu.slice()])) }); } catch (e) {
        if (!(e instanceof PhotoRefusee)) throw e;
        refus.push({ ou: lieuPhoto(p), message: `Non reprise. ${e.message}` });
      }
    }
    if (!depasse()) this.#pretes = { de, bonnes, refus };
    return { bonnes, refus };
  }

  /** Le fichier de photos de cette année est là, sans cette photo. */
  #disparue(p: LieuPhoto): boolean { return this.tri.annees.some((a) => a.annee === p.annee && a.photos !== null) && !this.tri.photos.some((x) => x.annee === p.annee && x.cle === clePhoto(p)); }

  /** Les données d'abord, en une fois ; puis chaque photo. Une photo ratée est dite, et revient à la prochaine reprise. */
  async enregistrer(): Promise<void> {
    if (this.travail || this.etape !== "comparaison") return;
    const etat = this.#etat, tour = this.#tour;
    if (this.#vu !== etat.dossier) { await this.#controler(); if (!this.erreur) this.erreur = "Les données d'ici ont changé entre-temps. Vérifier de nouveau, puis confirmer."; return; }
    const { plan, final, photosAPrendre: photos, photosASupprimer: supprimees, moisRepris: mois } = this, vues = photosVues(plan?.remplaceExemple ? [] : this.#vues, this.photos, this.anciens, (p) => this.#disparue(p)), echecs: string[] = [];
    this.erreur = ""; this.travail = "Enregistrement…";
    const ok = await etat.enregistrer(final, async (s) => {
      await s.enregistrerReprise(final, plan?.base ?? null, vues);
      // À partir d'ici les données sont reprises : un échec se dit, il ne les remet pas en cause.
      if (plan?.remplaceExemple) for (const p of etat.photos) try { await s.supprimerPhoto(p.annee, p.mois, p.face); } catch (e) { echecs.push(`${lieuPhoto(p)} : ${phraseErreur(e)}`); }
      for (const p of supprimees) try { await s.supprimerPhoto(p.annee, p.mois, p.face); } catch (e) { echecs.push(`${lieuPhoto(p)} : ${phraseErreur(e)}`); }
      for (const [i, p] of photos.entries()) {
        this.travail = `Enregistrement des photos : ${i + 1} sur ${photos.length}`;
        // Sa date d'origine : c'est elle qui dira, à la prochaine reprise, si la photo a changé.
        try { await s.ecrirePhoto(p.annee, p.mois, p.face, p.contenu, p.modifieLe); } catch (e) { echecs.push(`${lieuPhoto(p)} : ${phraseErreur(e)}`); }
      }
      try { etat.photos = await s.listerPhotos(); } catch { /* la liste est relue à la prochaine ouverture */ }
    });
    const n = Math.max(0, photos.length - echecs.length);
    if (ok) {
      etat.message = null; // un « Annuler » d'avant ne s'applique plus
      etat.saisie.oublier();
      if (etat.page === "saisie") etat.saisie.ouvrirParDefaut();
    }
    if (tour !== this.#tour) { if (ok) etat.message = { texte: `Reprise terminée : ${mois} mois, ${n} photos.` }; return; } // fenêtre remplacée par une copie ouverte entre-temps
    this.travail = "";
    if (!ok) { this.erreur = "Rien n'a été repris. Les données d'ici n'ont pas changé."; this.#vu = null; return; }
    const d = etat.dossier, annees = this.tri.annees.map(({ annee }) => ({ annee, mois: vivants(d.mois).filter((m) => m.annee === annee).length, photos: etat.photos.filter((p) => p.annee === annee).length }));
    this.resultat = { mois, photos: n, echecs, annees }; this.etape = "resultat";
  }
}
