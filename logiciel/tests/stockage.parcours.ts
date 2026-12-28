/**
 * Enregistre ce que tauri.ts demande pendant toutes les exigences, avec la réponse attendue (celle de la
 * mémoire). src-tauri/tests/parcours.rs rejoue le tout sur la vraie base : les deux réalisations sont
 * donc jugées par la même suite. Refaire le fichier : ECRIRE_JEUX=1 npm test
 */
import { ErreurStockage, PHOTO_MAX, type Face, type Identite, type PhotoReprise, type Stockage } from "../src/stockage/contrat.ts";
import { stockageMemoire } from "../src/stockage/memoire.ts";
import type { DonneeModule, Dossier, Employeur, ModuleRegle, Reglages, SmicAjoute } from "../src/core/modele.ts";
import { stockageTauri } from "../src/stockage/tauri.ts";
import { copiesMemoire, type GestesCopies, type Mauvais } from "../src/stockage/copies-memoire.ts";
import { copiesTauri } from "../src/stockage/copies-tauri.ts";
import { EXIGENCES } from "./stockage.conformite.ts";
import { EXIGENCES_COPIES, type Poste } from "./stockage.copies.ts";

type Ref = { readonly annee: number; readonly mois: number; readonly face: Face };
interface Donnees { readonly [cle: string]: unknown }
interface Etape { readonly commande: string; readonly donnees: number; readonly entete?: string; readonly reponse?: number; readonly erreur?: string }
export interface Parcours { readonly valeurs: readonly unknown[]; readonly parcours: readonly { readonly nom: string; readonly etapes: readonly Etape[] }[] }
type Invoke = (commande: string, donnees: Donnees | Uint8Array, options?: { headers?: Record<string, string> }) => Promise<unknown>;

/** Heure fixe : le jeu enregistré ne doit pas changer d'un essai à l'autre. */
const HEURE = () => new Date("2026-12-27T10:00:00.000Z");
/** Joue le rôle de l'ordinateur, avec la mémoire derrière. */
export function fauxOrdinateur(s: Stockage, c = copiesMemoire(s, HEURE)): Invoke {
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
        case "ecrire_employeur": return s.ecrireEmployeur(d["employeur"] as Employeur);
        case "ecrire_modules": return s.ecrireModules(d["modules"] as ModuleRegle[]);
        case "ecrire_donnee_module": return s.ecrireDonneeModule(d["donnee"] as DonneeModule);
        case "ecrire_smic_ajoutes": return s.ecrireSmicAjoutes(d["liste"] as SmicAjoute[]);
        case "ecrire_ensemble": return s.ecrireEnsemble(d["ensemble"] as Parameters<Stockage["ecrireEnsemble"]>[0]);
        case "remplacer_dossier": return s.remplacerDossier(d["dossier"] as Dossier);
        case "lire_photo": { const p = await s.lirePhoto(r.annee, r.mois, r.face); return p.buffer; }
        case "supprimer_photo": return s.supprimerPhoto(r.annee, r.mois, r.face);
        case "lister_photos": return s.listerPhotos();
        case "lire_base_reprise": return s.lireBaseReprise();
        case "enregistrer_reprise": return s.enregistrerReprise(d["dossier"] as Dossier, d["base"] as Dossier | null, d["photos"] as PhotoReprise[]);
        case "lire_photos_reprises": return s.lirePhotosReprises();
        case "tout_effacer": return s.toutEffacer();
        case "copie_etats": return c.etats();
        case "copie_remettre_etat": return c.remettreEtat(d["reference"] as string);
        case "copie_oublier_etat": return c.oublierEtat(d["reference"] as string);
        case "copie_faire": return c.faire();
        case "copie_derniere": return c.derniere();
        case "copie_choisir": return c.choisir();
        case "copie_demandee": return c.demandee();
        case "copie_restaurer": return c.restaurer(d["reference"] as string);
        case "copie_annuler_restauration": return c.annulerRestauration();
        // Gestes faits hors de la page : le parcours de Rust les refait à sa façon.
        case "essai:choisir": return c.gestes.choisir(d["nom"] as string | null);
        case "essai:doubleCliquer": return c.gestes.doubleCliquer(d["nom"] as string);
        case "essai:deposer": return c.gestes.deposer(d["nom"] as string, d["genre"] as Mauvais, d["modele"] as string);
        default: throw new Error(`Commande inconnue : ${commande}`);
      }
    };
    // Tauri rend un objet simple, jamais une classe.
    try { return await reponse(); } catch (e) { throw e instanceof ErreurStockage ? { code: e.code, message: e.message } : e; }
  };
}
export const brancher = (invoke: Invoke): void => { Object.assign(globalThis, { window: { __TAURI_INTERNALS__: { invoke } } }); };

/** Les gestes passent par le même chemin que les commandes : ils sont donc enregistrés avec elles. */
export function posteTauri(invoke: Invoke): Poste {
  brancher(invoke);
  const g: GestesCopies = { choisir: async (nom) => { await invoke("essai:choisir", { nom }); }, doubleCliquer: async (nom) => { await invoke("essai:doubleCliquer", { nom }); }, deposer: async (nom, genre, modele) => { await invoke("essai:deposer", { nom, genre, modele }); } };
  return { s: stockageTauri(), c: copiesTauri(), g };
}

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
  const tout = [...EXIGENCES.map(({ nom, verifier }) => ({ nom, verifier: (p: Poste) => verifier(p.s) })), ...EXIGENCES_COPIES.map(({ nom, verifier }) => ({ nom: `copies : ${nom}`, verifier }))];
  for (const { nom, verifier } of tout) {
    const etapes: Etape[] = [], reel = fauxOrdinateur(stockageMemoire());
    const poste = posteTauri(async (commande, donnees, options) => {
      const entete = options?.headers?.["x-photo"], base = { commande, donnees: garder(donnees), ...(entete === undefined ? {} : { entete }) }, rang = etapes.push(base) - 1;
      try { const r = await reel(commande, donnees, options); etapes[rang] = { ...base, reponse: garder(r) }; return r; }
      catch (e) { etapes[rang] = { ...base, erreur: (e as { code: string }).code }; throw e; }
    });
    await verifier(poste); parcours.push({ nom, etapes });
  }
  valeurs.push({ PHOTO_MAX });
  return { valeurs, parcours };
}
