/**
 * Enregistre ce que tauri.ts demande pendant toutes les exigences, avec la réponse attendue (celle de la
 * mémoire). src-tauri/tests/parcours.rs rejoue le tout sur la vraie base : les deux réalisations sont
 * donc jugées par la même suite. Refaire le fichier : ECRIRE_JEUX=1 npm test
 */
import { ErreurStockage, PHOTO_MAX, type Face, type Identite, type Stockage } from "../src/stockage/contrat.ts";
import { stockageMemoire } from "../src/stockage/memoire.ts";
import type { Dossier, Reglages, SmicAjoute } from "../src/core/modele.ts";
import { stockageTauri } from "../src/stockage/tauri.ts";
import { EXIGENCES } from "./stockage.conformite.ts";

type Ref = { readonly annee: number; readonly mois: number; readonly face: Face };
interface Donnees { readonly [cle: string]: unknown }
interface Etape { readonly commande: string; readonly donnees: number; readonly entete?: string; readonly reponse?: number; readonly erreur?: string }
export interface Parcours { readonly valeurs: readonly unknown[]; readonly parcours: readonly { readonly nom: string; readonly etapes: readonly Etape[] }[] }
type Invoke = (commande: string, donnees: Donnees | Uint8Array, options?: { headers?: Record<string, string> }) => Promise<unknown>;

/** Joue le rôle de l'ordinateur, avec la mémoire derrière. */
export function fauxOrdinateur(s: Stockage): Invoke {
  return async (commande, d, options) => {
    const reponse = async (): Promise<unknown> => {
      if (d instanceof Uint8Array) {
        if (commande !== "ecrire_photo") throw new Error(commande);
        const r = JSON.parse(options?.headers?.["x-photo"] ?? "") as Ref & { modifieLe: string }; return s.ecrirePhoto(r.annee, r.mois, r.face, d, r.modifieLe);
      }
      const r = d as unknown as Ref;
      switch (commande) {
        case "lire_dossier": return s.lireDossier();
        case "repartir_de_zero": return s.repartirDeZero();
        case "ecrire_identite": return s.ecrireIdentite(d["identite"] as Identite);
        case "ecrire_reglages": return s.ecrireReglages(d["reglages"] as Reglages);
        case "ecrire_smic_ajoutes": return s.ecrireSmicAjoutes(d["liste"] as SmicAjoute[]);
        case "ecrire_ensemble": return s.ecrireEnsemble(d["ensemble"] as Parameters<Stockage["ecrireEnsemble"]>[0]);
        case "remplacer_dossier": return s.remplacerDossier(d["dossier"] as Dossier);
        case "lire_photo": { const p = await s.lirePhoto(r.annee, r.mois, r.face); return p.buffer; }
        case "supprimer_photo": return s.supprimerPhoto(r.annee, r.mois, r.face);
        case "lister_photos": return s.listerPhotos();
        default: throw new Error(`Commande inconnue : ${commande}`);
      }
    };
    // Tauri rend un objet simple, jamais une classe.
    try { return await reponse(); } catch (e) { throw e instanceof ErreurStockage ? { code: e.code, message: e.message } : e; }
  };
}
export const brancher = (invoke: Invoke): void => { Object.assign(globalThis, { window: { __TAURI_INTERNALS__: { invoke } } }); };

/** Une photo de 12 Mo n'a rien à faire dans le dépôt : on garde son début, sa taille et l'octet répété. */
function resumer(o: Uint8Array): unknown {
  if (o.length <= 16) return { octets: [...o] };
  const debut = [...o.subarray(0, 16)], suite = o[16] ?? 0;
  if (!o.subarray(16).every((x) => x === suite)) throw new Error("photo d'essai trop variée");
  return { octets: debut, taille: o.length, suite };
}

export async function enregistrer(): Promise<Parcours> {
  const valeurs: unknown[] = [], vues = new Map<string, number>(), parcours: { nom: string; etapes: Etape[] }[] = [];
  const ranger = (v: unknown): number => { const t = JSON.stringify(v ?? null), n = vues.get(t) ?? valeurs.length; if (n === valeurs.length) { valeurs.push(JSON.parse(t)); vues.set(t, n); } return n; };
  const garder = (v: unknown) => ranger(v instanceof Uint8Array ? resumer(v) : v instanceof ArrayBuffer ? resumer(new Uint8Array(v)) : v);
  for (const { nom, verifier } of EXIGENCES) {
    const etapes: Etape[] = [], reel = fauxOrdinateur(stockageMemoire());
    brancher(async (commande, donnees, options) => {
      const entete = options?.headers?.["x-photo"], base = { commande, donnees: garder(donnees), ...(entete === undefined ? {} : { entete }) }, rang = etapes.push(base) - 1;
      try { const r = await reel(commande, donnees, options); etapes[rang] = { ...base, reponse: garder(r) }; return r; }
      catch (e) { etapes[rang] = { ...base, erreur: (e as { code: string }).code }; throw e; }
    });
    await verifier(stockageTauri()); parcours.push({ nom, etapes });
  }
  valeurs.push({ PHOTO_MAX });
  return { valeurs, parcours };
}
