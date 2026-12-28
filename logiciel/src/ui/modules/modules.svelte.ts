/** Les modules, vus par les écrans : lesquels sont actifs, leurs réglages, leurs données. Tout s'enregistre par `etat.enregistrer`. */
import { estActif, reglagesDe, type Module, type Question } from "../../modules/contrat.ts";
import type { DocumentsModule, EcransModule, HorairesModule, Note, NotesModule, Permission, VueModule } from "../../modules/ecrans.ts";
import { ecransDe, MODULES } from "../../modules/registre.ts";
import type { DonneeModule, Dossier, Jour, Json, ModuleRegle } from "../../core/modele.ts";
import type { Bloc } from "../../core/documents.ts";
import type { DateIso } from "../../core/types.ts";
import type { PointAffiche } from "../accueil/lecture.ts";
import type { Etat } from "../etat.svelte.ts";
import type { MoisOuvert } from "../saisie/ouvert.svelte.ts";

export type AvecId<T> = T & { readonly id: string };

export class Modules {
  readonly #etat: Etat;
  constructor(etat: Etat) { this.#etat = etat; }

  /** Tous ceux livrés avec le logiciel. */
  readonly liste: readonly Module[] = MODULES;
  /** Un texte, pour que rien ne soit redessiné tant que la liste des modules actifs reste la même. */
  readonly #cles: string = $derived.by(() => this.liste.filter((m) => this.#estActif(m, this.#etat.dossier)).map((m) => m.id).join(" "));
  readonly #actifs: readonly Module[] = $derived.by(() => { const cles = this.#cles.split(" "); return this.liste.filter((m) => cles.includes(m.id)); });
  get actifs(): readonly Module[] { return this.#actifs; }
  actif(id: string): boolean { return this.#actifs.some((m) => m.id === id); }
  #trouver(id: string): Module { const m = this.liste.find((x) => x.id === id); if (!m) throw new RangeError(`Module inconnu : ${id}`); return m; }

  // --- Un module qui plante ne doit rien casser : sa part est laissée vide, et c'est dit une fois.
  readonly #enPanne = new Set<string>();
  signaler(id: string, erreur: unknown): void {
    if (this.#enPanne.has(id)) return;
    this.#enPanne.add(id); console.warn(`Module ${id} :`, erreur);
    // Après le calcul en cours : un écran ne change pas l'état pendant qu'il se dessine.
    queueMicrotask(() => { this.#etat.message = { texte: `« ${this.liste.find((m) => m.id === id)?.nom ?? id} » a rencontré un problème. Le reste n'est pas touché.`, genre: "erreur" }; });
  }
  #essayer<T>(id: string, f: () => T, sinon: T): T { try { return f(); } catch (e) { this.signaler(id, e); return sinon; } }
  /** Dans le doute, une situation reste active : ses données comptent peut-être dans la déclaration. */
  #estActif(m: Module, d: Dossier): boolean { return this.#essayer(m.id, () => estActif(m, d), m.famille === "situation"); }

  // --- Ce que les modules actifs ajoutent
  #part<C extends keyof EcransModule>(cle: C): AvecId<{ readonly part: NonNullable<EcransModule[C]> }>[] { return this.#actifs.flatMap((m) => { const part = ecransDe(m.id)[cle]; return part === undefined ? [] : [{ id: m.id, part: part as NonNullable<EcransModule[C]> }]; }); }
  readonly #permis: readonly Permission[] = $derived.by(() => this.#part("permet").flatMap((x) => x.part));
  /** Une situation active, ou déjà utilisée, ouvre ces écrans de la base. */
  permet(x: Permission): boolean { return this.#permis.includes(x); }
  readonly vues: readonly AvecId<VueModule>[] = $derived.by(() => this.#part("vue").map(({ id, part }) => ({ ...part, id })));
  /** Vue choisie. null : le tableau, y compris quand la vue enregistrée n'est plus active. */
  readonly vue: AvecId<VueModule> | null = $derived.by(() => this.vues.find((v) => v.id === this.#etat.dossier.reglages.vueSaisie) ?? null);
  /** Les présences peuvent se relire semaine par semaine. Sinon, aucun texte n'en parle : tout se valide en une fois, depuis le tableau. */
  get parSemaine(): boolean { return this.vues.some((v) => v.montre === "semaine"); }
  readonly horaires: readonly AvecId<HorairesModule>[] = $derived.by(() => this.#part("horaires").map(({ id, part }) => ({ ...part, id, lire: (j: Jour) => this.#essayer(id, () => part.lire(j), []) })));
  /** Le jour porte un horaire d'un module actif. */
  readonly aUnHoraire: (j: Jour) => boolean = $derived.by(() => { const l = this.horaires; return (j: Jour) => l.some((h) => h.lire(j).length > 0); });
  notes(ouvert: MoisOuvert): AvecId<Omit<NotesModule, "du"> & { readonly notes: ReadonlyMap<DateIso, Note> }>[] {
    return this.#part("notes").map(({ id, part }) => ({ id, titre: part.titre, sans: part.sans, notes: this.#essayer(id, () => part.du(ouvert), new Map<DateIso, Note>()) }));
  }
  get points(): PointAffiche[] { return this.#part("points").flatMap(({ id, part }) => this.#essayer(id, () => [...part(this.#etat)], [])); }

  /** Blocs des modules actifs pour un document. Un module qui plante n'empêche pas le document : sa part manque, et c'est dit. */
  documents(genre: keyof DocumentsModule, annee: number, mois: number): AvecId<{ readonly blocs: readonly Bloc[] }>[] {
    return this.#part("documents").map(({ id, part }) => ({ id, blocs: this.#essayer(id, () => part[genre]?.(this.#etat, annee, mois) ?? [], []) })).filter((x) => x.blocs.length > 0);
  }
  get aide(): AvecId<{ readonly nom: string; readonly questions: readonly Question[] }>[] { return this.#actifs.flatMap((m) => (m.aide?.length ? [{ id: m.id, nom: m.nom, questions: m.aide }] : [])); }

  // --- Activer, désactiver, régler
  /** Phrase qui dit où une situation sert déjà ; null : elle peut être désactivée. */
  retenu(id: string): string | null { const m = this.#trouver(id); return this.#essayer(id, () => m.utilise?.(this.#etat.dossier) ?? null, "ses données n'ont pas pu être relues"); }
  reglages(id: string): Json { return reglagesDe(this.#trouver(id), this.#etat.dossier); }
  activer(id: string): Promise<boolean> { return this.#ecrire(id, { actif: true }); }
  /** Garde les réglages et les données. Refusé, avec la raison, tant qu'une situation sert. */
  async desactiver(id: string): Promise<boolean> {
    const raison = this.retenu(id);
    if (raison !== null) { this.#etat.message = { texte: `« ${this.#trouver(id).nom} » ne peut pas être désactivé : ${raison}. Le retirer fausserait la déclaration.` }; return false; }
    return this.#ecrire(id, { actif: false });
  }
  regler(id: string, reglages: Json): Promise<boolean> { return this.#ecrire(id, { reglages }); }
  #ecrire(id: string, x: Partial<Omit<ModuleRegle, "id">>): Promise<boolean> {
    const m = this.#trouver(id), d = this.#etat.dossier, avant = d.modules.find((y) => y.id === id) ?? { id, actif: false, reglages: m.reglages.depart }, apres: ModuleRegle = { ...avant, ...x };
    // Les modules inconnus de cette version restent dans la liste.
    const modules = d.modules.some((y) => y.id === id) ? d.modules.map((y) => (y.id === id ? apres : y)) : [...d.modules, apres];
    return this.#etat.enregistrer({ ...d, modules }, (s) => s.ecrireModules(modules));
  }

  // --- Données d'un module : du JSON, rangé par clé. Comprises dans les copies de sauvegarde.
  lire(id: string, cle: string): Json { return this.#etat.dossier.donneesModules.find((x) => x.module === id && x.cle === cle)?.valeur ?? null; }
  /** null retire la donnée. */
  ecrire(id: string, cle: string, valeur: Json): Promise<boolean> {
    this.#trouver(id);
    const d = this.#etat.dossier, x: DonneeModule = { module: id, cle, valeur, modifieLe: this.#etat.contexte.maintenant }, i = d.donneesModules.findIndex((y) => y.module === id && y.cle === cle);
    const donneesModules = valeur === null ? d.donneesModules.filter((_, k) => k !== i) : i < 0 ? [...d.donneesModules, x] : d.donneesModules.map((y, k) => (k === i ? x : y));
    return this.#etat.enregistrer({ ...d, donneesModules }, (s) => s.ecrireDonneeModule(x));
  }
}
