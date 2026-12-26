import { invoke, type InvokeArgs, type InvokeOptions } from "@tauri-apps/api/core";
import type { Dossier } from "../core/modele.ts";
import { ErreurStockage, type CodeErreur, type InfoPhoto, type Stockage } from "./contrat.ts";

const CODES: Readonly<Record<CodeErreur, true>> = { "fichier-abime": true, "version-recente": true, "deja-ouvert": true, "disque-plein": true, "photo-refusee": true, introuvable: true, autre: true };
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

/** En JSON, NaN, l'infini et `undefined` deviendraient « vide » sans prévenir. */
function verifier(x: unknown): void {
  if (x === undefined || (typeof x === "number" && !Number.isFinite(x))) throw new ErreurStockage("autre", "Ces données ne sont pas valables. Rien n'a été enregistré.");
  if (typeof x === "object" && x !== null) for (const v of Object.values(x)) verifier(v);
}

async function demander<T>(commande: string, donnees: InvokeArgs = {}, options?: InvokeOptions): Promise<T> {
  try {
    if (!(donnees instanceof Uint8Array)) verifier(donnees);
    return await invoke<T>(commande, donnees, options);
  } catch (e) { throw traduire(e); }
}

/** Données sur l'ordinateur, dans la base tenue par src-tauri. */
export function stockageTauri(): Stockage {
  const ensemble: Stockage["ecrireEnsemble"] = (ensemble) => demander("ecrire_ensemble", { ensemble });
  return {
    lireDossier: () => demander<Dossier>("lire_dossier"),
    ecrireIdentite: ({ prenom, nom, employeur }) => demander("ecrire_identite", { identite: { prenom, nom, employeur } }),
    ecrireReglages: (reglages) => demander("ecrire_reglages", { reglages }),
    ecrireSmicAjoutes: (liste) => demander("ecrire_smic_ajoutes", { liste }),
    ecrireEnfant: (e) => ensemble({ enfants: [e] }),
    ecrireAbsence: (a) => ensemble({ absences: [a] }),
    ecrireAnnee: (a) => ensemble({ annees: [a] }),
    ecrireMois: (m) => ensemble({ mois: [m] }),
    ecrireEnsemble: ensemble,
    remplacerDossier: (dossier) => demander("remplacer_dossier", { dossier }),
    // Les octets partent tels quels ; ce qui désigne la photo voyage à côté, dans un en-tête.
    ecrirePhoto: (annee, mois, face, contenu, modifieLe) => demander<InfoPhoto>("ecrire_photo", contenu, { headers: { "x-photo": JSON.stringify({ annee, mois, face, modifieLe }) } }),
    lirePhoto: async (annee, mois, face) => new Uint8Array(await demander<ArrayBuffer>("lire_photo", { annee, mois, face })),
    supprimerPhoto: (annee, mois, face) => demander("supprimer_photo", { annee, mois, face }),
    listerPhotos: () => demander<InfoPhoto[]>("lister_photos")
  };
}
