/** Ce que les écrans partagent : les données lues, la page ouverte, le message du bas. Les écritures passent toutes par `enregistrer`. */
import { dossierVide, reglagesAffichage, type Dossier } from "../core/modele.ts";
import { lireDate, type DateIso } from "../core/types.ts";
import { estExemple } from "../exemple/exemple.ts";
import type { Contexte } from "../core/contexte.ts";
import { ErreurStockage, type Face, type InfoPhoto, type Stockage } from "../stockage/contrat.ts";
import type { Copies } from "../stockage/copies.ts";
import type { Documents } from "../stockage/documents.ts";
import type { MisesAJour } from "../stockage/mises-a-jour.ts";
import type { Page } from "./affichage.ts";
import { Modules } from "./modules/modules.svelte.ts";
import { MoisOuvert } from "./saisie/ouvert.svelte.ts";
import type { CleEtape, MessageBref } from "./composants/index.ts";
import { tableau } from "./composants/messages.svelte.ts";

/** Date de l'ordinateur, à l'heure locale (et non en temps universel : le soir, la date serait fausse). */
export function dateLocale(d: Date): DateIso {
  const p = (n: number) => String(n).padStart(2, "0"), iso = lireDate(`${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`);
  if (!iso) throw new RangeError("Date de l'ordinateur non valable.");
  return iso;
}
const enErreur = (e: unknown): ErreurStockage => (e instanceof ErreurStockage ? e : new ErreurStockage("autre", "Un problème inattendu est survenu."));

export type PartieAnnee = "mois" | "declaration" | "justificatifs";
export type PartieParametres = "personne" | "enfants" | "absences" | "repas" | "smic" | "modules" | "logiciel";

export class Etat {
  readonly #stockage: Stockage;
  #file: Promise<void> = Promise.resolve();
  /** Change à chaque échec : les écritures préparées avant, sur des données qui n'ont pas été gardées, sont abandonnées. */
  #generation = 0;
  dossier = $state.raw<Dossier>(dossierVide());
  photos = $state.raw<readonly InfoPhoto[]>([]);
  phase = $state<"ouverture" | "pret" | "bloque">("ouverture");
  blocage = $state.raw<ErreurStockage | null>(null);
  page = $state<Page>("accueil");
  message = $state.raw<MessageBref | null>(null);
  /** Relue à chaque minute : le logiciel peut rester ouvert après minuit. */
  instant = $state.raw(new Date());
  readonly #horloge: () => Date;
  readonly saisie = new MoisOuvert(this);
  readonly modules = new Modules(this);

  /** `horloge` : fixée par les essais seulement. */
  constructor(stockage: Stockage, horloge: () => Date = () => new Date(), copies: Copies | null = null, outils: { readonly documents?: Documents | null; readonly misesAJour?: MisesAJour | null } = {}) { this.copies = copies; this.documents = outils.documents ?? null; this.misesAJour = outils.misesAJour ?? null; this.#stockage = stockage; this.#horloge = horloge; this.instant = horloge(); }

  /** Copies de sauvegarde ; null hors du logiciel, tant qu'aucune réalisation n'est fournie. */
  readonly copies: Copies | null;
  /** Enregistrer ou imprimer un document ; null : pas possible ici. */
  readonly documents: Documents | null;
  readonly misesAJour: MisesAJour | null;
  /** Page Années : ce qui est ouvert. `annee` 0 : la plus utile. */
  annees = $state.raw<{ readonly annee: number; readonly partie: PartieAnnee }>({ annee: 0, partie: "mois" });
  /** Partie des Paramètres à déplier et à montrer en arrivant. */
  partieParametres = $state<PartieParametres | null>(null);
  /** Saisie ouverte depuis une autre page : le bouton de retour y ramène. */
  retour = $state<"annees" | "accueil" | null>(null);
  /** Fenêtres ouvertes depuis plusieurs pages ; « module:… » : celle d'un module. */
  fenetre = $state<"sauvegarde" | "affichage" | "aide" | "documents" | `module:${string}` | null>(null);

  /** Document à montrer dans l'aperçu. `mois` null : pas de choix « mois ». */
  document = $state.raw<{ readonly genre: "mois" | "annee" | "dossier"; readonly annee: number; readonly mois: number | null } | null>(null);
  /** Ouvre l'aperçu d'un document, d'où il s'imprime ou s'enregistre. */
  voirDocument(genre: "mois" | "annee" | "dossier", annee: number, mois: number | null = null): void { this.document = { genre, annee, mois }; this.fenetre = "documents"; }

  // --- Navigation. Une fois `peutQuitter()` demandé, seuls moyens de changer de page depuis un écran.
  // Tant que rien n'est saisi, seule la première ouverture s'affiche : aucun détour n'ouvre une page.
  #fermee(): boolean { if (this.vide) { this.retour = null; this.page = "accueil"; } return this.vide; }
  aller(page: Page): void { if (this.#fermee()) return; this.retour = null; if (page === "saisie") this.saisie.ouvrirParDefaut(); this.page = page; }
  versMois(annee: number, mois: number, etape: CleEtape = "presences", jour: DateIso | null = null): void {
    if (this.#fermee()) return;
    this.retour = this.page === "annees" || this.page === "accueil" ? this.page : this.retour;
    this.saisie.ouvrir(annee, mois, etape, jour); this.page = "saisie";
  }
  versAnnee(annee: number, partie: PartieAnnee = "mois"): void { this.annees = { annee, partie }; this.aller("annees"); }
  versParametres(partie: PartieParametres): void { this.partieParametres = partie; this.aller("parametres"); }

  /** Remplace toutes les données (exemple, reprise, restauration). */
  remplacer(d: Dossier): Promise<boolean> {
    const fini = this.enregistrer(d, (s) => s.remplacerDossier(d));
    this.saisie.oublier();
    if (this.page === "saisie") this.saisie.ouvrirParDefaut();
    return fini;
  }

  /**
   * Tout, photos comprises, une fois finis les gestes en cours : une photo encore en préparation s'enregistrerait après. L'écran ne
   * change qu'une fois l'effacement fait ; `effacees` : juste avant, pour ce qui est gardé ailleurs que dans les données.
   */
  async toutEffacer(effacees: () => void = () => {}): Promise<boolean> {
    await this.terminer();
    const reglages = reglagesAffichage(this.dossier.reglages), fait = await this.enregistrer(this.dossier, (s) => s.toutEffacer());
    if (fait) { effacees(); this.dossier = { ...dossierVide(), reglages }; this.photos = []; this.#echecsPhoto.clear(); this.saisie.oublier(); this.page = "accueil"; }
    return fait;
  }

  /** Rien n'a encore été saisi, à part l'affichage : première ouverture. La moindre donnée, même sans prénom, l'exclut. */
  get vide(): boolean { const d = this.dossier; return !d.prenom && !d.nom && !d.employeur && ![d.enfants, d.absences, d.smicAjoutes, d.annees, d.mois, this.photos].some((l) => l.length); }
  get exemple(): boolean { return estExemple(this.dossier); }

  relireHeure(): void { this.instant = this.#horloge(); }

  get contexte(): Contexte { return { ...this.dossier, aujourdhui: dateLocale(this.instant), maintenant: this.#horloge().toISOString() }; }

  async ouvrir(): Promise<void> {
    this.phase = "ouverture";
    await this.#file;
    // Rouvert juste après avoir été fermé : l'ancien finit de se fermer, on patiente environ 3 s avant de l'annoncer.
    for (let essai = 0; ; essai++) {
      try { await this.#relire(); this.blocage = null; this.phase = "pret"; return; } catch (e) {
        const erreur = enErreur(e);
        if (erreur.code === "deja-ouvert" && essai < 10) { await new Promise((r) => { setTimeout(r, 300); }); continue; }
        this.blocage = erreur; this.phase = "bloque"; return;
      }
    }
  }
  /** Quand la base a disparu, et seulement sur demande. */
  async repartirDeZero(): Promise<void> {
    try { await this.#stockage.repartirDeZero(); } catch (e) { this.blocage = enErreur(e); return; }
    await this.ouvrir();
  }
  /** Avant de fermer : le champ en cours est validé, puis on attend la fin des enregistrements, photos en préparation comprises. */
  async terminer(): Promise<void> {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    while (this.#gestes.size) await Promise.all([...this.#gestes.values()]);
    await this.#file;
  }
  /** Se termine quand tout ce qui a été demandé jusqu'ici est enregistré ou refusé. */
  enregistre(): Promise<void> { return this.#file; }
  async #relire(): Promise<void> {
    const [d, p] = [await this.#stockage.lireDossier(), await this.#stockage.listerPhotos()];
    this.dossier = d; this.photos = p;
  }

  /**
   * L'écran change tout de suite, l'enregistrement suit, l'un après l'autre et dans l'ordre. En cas d'échec, l'écran revient
   * à ce qui est vraiment sur l'ordinateur : il ne montre jamais une saisie qui n'est pas gardée.
   */
  enregistrer(apres: Dossier, ecrire: (s: Stockage) => Promise<void>): Promise<boolean> {
    this.dossier = apres;
    const generation = this.#generation;
    const tour = this.#file.then(async () => {
      if (generation !== this.#generation) return false;
      try { await ecrire(this.#stockage); return true; } catch (e) {
        this.#generation++;
        this.message = { texte: `Non enregistré. ${enErreur(e).message}`, genre: "erreur" };
        // Ce qui a été saisi pendant la relecture s'appuie sur l'ancien écran : abandonné aussi, et l'écran montre ce qui est gardé.
        try { await this.#relire(); this.#generation++; } catch (e2) { this.blocage = enErreur(e2); this.phase = "bloque"; }
        return false;
      }
    });
    this.#file = tour.then(() => undefined);
    return tour;
  }

  // --- Photos de la fiche de présence. Même file que les autres écritures : une lecture voit toujours la dernière photo demandée.
  // Rien n'est montré avant d'être sur l'ordinateur ; un échec est affiché et ne touche pas aux saisies en attente.
  readonly #gestes = new Map<string, Promise<void>>();
  readonly #echecsPhoto = new Map<string, MessageBref>();
  /** Faces dont un geste n'est pas fini (`clePhoto`), même si la fenêtre a été refermée. */
  photosEnCours = $state.raw<ReadonlySet<string>>(new Set());
  clePhoto(annee: number, mois: number, face: Face): string { return `${annee}-${mois}-${face}`; }
  /** Les gestes sur une même face se suivent. `depasse()` : un autre a été demandé depuis, celui-ci ne doit plus rien écrire. */
  gestePhoto(annee: number, mois: number, face: Face, geste: (depasse: () => boolean) => Promise<void>): Promise<void> {
    const cle = this.clePhoto(annee, mois, face), fait = (this.#gestes.get(cle) ?? Promise.resolve()).then(() => geste(() => this.#gestes.get(cle) !== tour));
    const finir = (): void => { if (this.#gestes.get(cle) === tour) { this.#gestes.delete(cle); this.photosEnCours = new Set(this.#gestes.keys()); } };
    const tour: Promise<void> = fait.then(finir, finir);
    this.#gestes.set(cle, tour); this.photosEnCours = new Set(this.#gestes.keys());
    return fait;
  }
  ecrirePhoto(annee: number, mois: number, face: Face, contenu: Uint8Array): Promise<boolean> {
    return this.#photo(this.clePhoto(annee, mois, face), "Photo non enregistrée.", async (s) => {
      const info = await s.ecrirePhoto(annee, mois, face, contenu, this.#horloge().toISOString());
      this.photos = [...this.#sansPhoto(annee, mois, face), info];
      return true;
    }, false);
  }
  supprimerPhoto(annee: number, mois: number, face: Face): Promise<boolean> {
    return this.#photo(this.clePhoto(annee, mois, face), "Photo non supprimée.", async (s) => { await s.supprimerPhoto(annee, mois, face); this.photos = this.#sansPhoto(annee, mois, face); return true; }, false);
  }
  /** null si elle n'a pas pu être lue (la raison est affichée). */
  lirePhoto(annee: number, mois: number, face: Face): Promise<Uint8Array | null> {
    return this.#photo(`lecture ${this.clePhoto(annee, mois, face)}`, "Photo non affichée.", (s) => s.lirePhoto(annee, mois, face), null);
  }
  #sansPhoto(annee: number, mois: number, face: Face): InfoPhoto[] { return this.photos.filter((p) => !(p.annee === annee && p.mois === mois && p.face === face)); }
  /** `quoi` : une réussite retire l'erreur restée affichée pour la même chose. */
  #photo<T>(quoi: string, echec: string, faire: (s: Stockage) => Promise<T>, sinon: T): Promise<T> {
    const tour = this.#file.then(async () => {
      try {
        const r = await faire(this.#stockage), ancien = this.#echecsPhoto.get(quoi);
        if (ancien) { this.#echecsPhoto.delete(quoi); tableau.fermer(ancien); }
        return r;
      } catch (e) {
        const m: MessageBref = { texte: `${echec} ${enErreur(e).message}`, genre: "erreur" };
        this.#echecsPhoto.set(quoi, m); this.message = m;
        // Seule la liste est relue : le dossier affiché peut avoir de l'avance sur des saisies encore en attente.
        try { this.photos = await this.#stockage.listerPhotos(); } catch (e2) { this.blocage = enErreur(e2); this.phase = "bloque"; }
        return sinon;
      }
    });
    this.#file = tour.then(() => undefined);
    return tour;
  }
}
