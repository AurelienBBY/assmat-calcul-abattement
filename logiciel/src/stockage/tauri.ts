import { invoke, type InvokeArgs, type InvokeOptions } from "@tauri-apps/api/core";
import type { Dossier } from "../core/modele.ts";
import { monterDossier, type DossierVersion1 } from "../core/versions.ts";
import { ErreurStockage, type CodeErreur, type InfoPhoto, type PhotoReprise, type Stockage } from "./contrat.ts";

const CODES: Readonly<Record<CodeErreur, true>> = { "fichier-abime": true, "version-recente": true, "deja-ouvert": true, "donnees-disparues": true, "lecture-seule": true, "disque-plein": true, "photo-refusee": true, introuvable: true, autre: true };
const estCode = (c: unknown): c is CodeErreur => typeof c === "string" && Object.hasOwn(CODES, c);

function traduire(brut: unknown): ErreurStockage {
  if (brut instanceof ErreurStockage) return brut;
  const o: { code?: unknown; message?: unknown } = typeof brut === "object" && brut !== null ? brut : {};
  const e = estCode(o.code) && typeof o.message === "string"
    ? new ErreurStockage(o.code, o.message)
    // Refus de Tauri lui-même, avant d'atteindre la base : donnée mal formée ou commande inconnue.
    : new ErreurStockage("autre", "Cette demande n'a pas pu être traitée. Rien n'a été enregistré.");
  e.cause = brut;
  return e;
}

/** En JSON, NaN, l'infini et `undefined` deviendraient « vide » sans prévenir ; un demi-caractère isolé rendrait toute la demande illisible. */
function verifier(x: unknown): void {
  if (x === undefined || (typeof x === "number" && !Number.isFinite(x)) || (typeof x === "string" && /\p{Surrogate}/u.test(x))) throw new ErreurStockage("autre", "Ces données ne sont pas valables. Rien n'a été enregistré.");
  if (typeof x === "object" && x !== null) for (const [cle, v] of Object.entries(x)) { verifier(cle); verifier(v); }
}

/** Copie prise au moment de la demande : l'écran peut continuer à modifier l'original pendant l'attente. */
function figer(donnees: Record<string, unknown> | Uint8Array): InvokeArgs {
  if (donnees instanceof Uint8Array) return donnees.slice();
  verifier(donnees); return JSON.parse(JSON.stringify(donnees)) as Record<string, unknown>;
}

/** Tauri traite les demandes en parallèle, sans garantir l'ordre : chacune attend donc la fin de la précédente, même en échec. */
let file: Promise<unknown> = Promise.resolve();
export async function demander<T>(commande: string, donnees: Record<string, unknown> | Uint8Array = {}, options?: InvokeOptions): Promise<T> {
  try {
    const figees = figer(donnees), tour = file.then(() => invoke<T>(commande, figees, options));
    file = tour.catch(() => undefined);
    return await tour;
  } catch (e) { throw traduire(e); }
}

/** Une fois faites les écritures déjà demandées, et sans retenir les suivantes : choisir un fichier peut durer. */
export async function demanderAPart<T>(commande: string, donnees: Record<string, unknown> = {}): Promise<T> {
  await file;
  try { return await invoke<T>(commande, donnees); } catch (e) { throw traduire(e); }
}

/** Données sur l'ordinateur, dans la base tenue par src-tauri. */
export function stockageTauri(): Stockage {
  const ensemble: Stockage["ecrireEnsemble"] = (ensemble) => demander("ecrire_ensemble", { ensemble });
  return {
    lireDossier: () => demander<Dossier>("lire_dossier"),
    repartirDeZero: () => demander("repartir_de_zero"),
    ecrireIdentite: ({ prenom, nom, employeur }) => demander("ecrire_identite", { identite: { prenom, nom, employeur } }),
    ecrireReglages: (reglages) => demander("ecrire_reglages", { reglages }),
    ecrireEmployeur: (employeur) => demander("ecrire_employeur", { employeur }),
    ecrireModules: (modules) => demander("ecrire_modules", { modules }),
    ecrireDonneeModule: (donnee) => demander("ecrire_donnee_module", { donnee }),
    ecrireSmicAjoutes: (liste) => demander("ecrire_smic_ajoutes", { liste }),
    ecrireEnfant: (e) => ensemble({ enfants: [e] }),
    ecrireAbsence: (a) => ensemble({ absences: [a] }),
    ecrireAnnee: (a) => ensemble({ annees: [a] }),
    ecrireMois: (m) => ensemble({ mois: [m] }),
    ecrireEnsemble: ensemble,
    // L'ordinateur la garde telle qu'elle a été écrite, parfois par une version plus ancienne.
    lireBaseReprise: async () => { const b = await demander<Dossier | DossierVersion1 | null>("lire_base_reprise"); return b && monterDossier(b); },
    lirePhotosReprises: () => demander<PhotoReprise[]>("lire_photos_reprises"),
    enregistrerReprise: (dossier, base, photos) => demander("enregistrer_reprise", { dossier, base, photos }),
    remplacerDossier: (dossier) => demander("remplacer_dossier", { dossier }),
    toutEffacer: () => demander("tout_effacer"),
    // Les octets partent tels quels ; ce qui désigne la photo voyage à côté, dans un en-tête.
    ecrirePhoto: (annee, mois, face, contenu, modifieLe) => demander<InfoPhoto>("ecrire_photo", contenu, { headers: { "x-photo": JSON.stringify({ annee, mois, face, modifieLe }) } }),
    lirePhoto: async (annee, mois, face) => new Uint8Array(await demander<ArrayBuffer>("lire_photo", { annee, mois, face })),
    supprimerPhoto: (annee, mois, face) => demander("supprimer_photo", { annee, mois, face }),
    listerPhotos: () => demander<InfoPhoto[]>("lister_photos")
  };
}
