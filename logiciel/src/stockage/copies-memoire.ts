import type { Dossier } from "../core/modele.ts";
import { ErreurStockage, type InfoPhoto, type PhotoReprise, type Stockage } from "./contrat.ts";
import type { CopieFaite, Copies, EtatGarde, ResumeCopie } from "./copies.ts";

interface Contenu { readonly faiteLe: string; readonly dossier: Dossier; readonly base: Dossier | null; readonly reprises: readonly PhotoReprise[]; readonly photos: readonly { readonly info: InfoPhoto; readonly contenu: Uint8Array }[] }
/** Fichiers à refuser, pour les essais. */
export type Mauvais = "abime" | "autre" | "recente";
const REFUS: Record<Mauvais, () => ErreurStockage> = {
  abime: () => new ErreurStockage("fichier-abime", "Cette copie est abîmée ou incomplète. Rien n'a été modifié. Essayez avec une autre copie."),
  autre: () => new ErreurStockage("autre", "Ce fichier n'est pas une copie d'AB'assmat. Rien n'a été modifié."),
  recente: () => new ErreurStockage("version-recente", "Cette copie vient d'une version plus récente du logiciel. Installez la dernière version pour l'ouvrir. Rien n'a été modifié.")
};
/** Ce que l'utilisatrice ferait hors de la page. */
export interface GestesCopies {
  /** Réponse à la prochaine boîte de dialogue, et aux suivantes ; null : choix annulé. */
  choisir(nom: string | null): Promise<void>;
  doubleCliquer(nom: string): Promise<void>;
  /** Pose un mauvais fichier ; `modele` : bonne copie d'où il est tiré. */
  deposer(nom: string, genre: Mauvais, modele: string): Promise<void>;
}

const resumer = ({ dossier: d, faiteLe, photos }: Contenu): ResumeCopie => {
  const mois = d.mois.filter((m) => m.supprimeLe === null);
  return { faiteLe, prenom: d.prenom, nom: d.nom, annees: [...new Set(mois.map((m) => m.annee))].sort((a, b) => a - b), moisClotures: mois.filter((m) => m.cloture).length, enfants: d.enfants.filter((e) => e.supprimeLe === null).length, photos: photos.length };
};

/** Une clé USB imaginaire, pour construire les écrans et pour les tests. */
export function copiesMemoire(s: Stockage, horloge: () => Date = () => new Date()): Copies & { readonly gestes: GestesCopies } {
  const cle = new Map<string, Contenu | Mauvais>(), ouvertes = new Map<string, Contenu>(), ecoutes = new Set<() => void>();
  let choix: string | null = "Copie.abbmat", derniere: CopieFaite | null = null, avant: string | null = null, numero = 0;
  const attendues: string[] = [], connues = new Set<string>(), gardes = new Map<string, Contenu>();
  /** Mêmes saisies et mêmes photos, réglages d'affichage à part. */
  const empreinte = (c: Contenu): string => JSON.stringify([{ ...c.dossier, reglages: null }, c.photos.map((p) => [p.info, [...p.contenu.slice(0, 64)]])]);
  const lire = async (): Promise<Contenu> => {
    const [dossier, base, reprises, infos] = [await s.lireDossier(), await s.lireBaseReprise(), await s.lirePhotosReprises(), await s.listerPhotos()], photos: Contenu["photos"][number][] = [];
    for (const info of infos) photos.push({ info, contenu: await s.lirePhoto(info.annee, info.mois, info.face) });
    return { faiteLe: horloge().toISOString(), dossier, base, reprises, photos };
  };
  const poser = async (c: Contenu): Promise<void> => {
    await s.remplacerDossier(c.dossier);
    for (const p of await s.listerPhotos()) await s.supprimerPhoto(p.annee, p.mois, p.face);
    for (const { info: i, contenu } of c.photos) await s.ecrirePhoto(i.annee, i.mois, i.face, contenu, i.modifieLe);
    if (c.base || c.reprises.length) await s.enregistrerReprise(c.dossier, c.base, c.reprises);
  };
  const ouvrir = (nom: string) => {
    const c = cle.get(nom);
    if (c === undefined) throw new ErreurStockage("introuvable", "Ce fichier n'a pas pu être lu. Vérifiez que la clé ou le disque est toujours branché, puis recommencez. Rien n'a été modifié.");
    if (typeof c === "string") throw REFUS[c]();
    const ref = `copie-${ouvertes.size + 1}`; ouvertes.set(ref, c);
    return { ref, nomFichier: nom, resume: resumer(c) };
  };
  const avecExtension = (nom: string): string => {
    if (/\.abbmat$/i.test(nom)) return nom;
    for (let n = 1; ; n++) { const x = n === 1 ? `${nom}.abbmat` : `${nom} (${n}).abbmat`; if (!cle.has(x)) return x; }
  };
  /** Comme src-tauri/src/base/restauration.rs : un contenu n'est gardé qu'une fois, et seuls s'effacent ceux qu'une copie contient déjà. */
  const remplacer = async (c: Contenu): Promise<void> => {
    const ici = await lire().catch(() => null), neuve = empreinte(c); let ref: string | null = null;
    if (ici) { ref = [...gardes].find(([, x]) => empreinte(x) === empreinte(ici))?.[0] ?? null; if (ref === null) { ref = String(++numero); gardes.set(ref, ici); } }
    await poser(c); avant = ref;
    let retrouvables = 0;
    for (const [r, x] of [...gardes].reverse()) { const e = empreinte(x), connue = connues.has(e); if (connue) retrouvables++; if (r !== avant && (e === neuve || (connue && retrouvables > 2))) gardes.delete(r); }
  };
  // Tout effacer emporte aussi ce que les copies ont laissé ici.
  const effacer = s.toutEffacer;
  Object.assign(s, { toutEffacer: async () => { await effacer(); gardes.clear(); connues.clear(); ouvertes.clear(); attendues.length = 0; avant = null; derniere = null; } });
  return {
    faire: async () => { if (choix === null) return null; const nom = avecExtension(choix), c = await lire(); cle.set(nom, c); connues.add(empreinte(c)); derniere = { nomFichier: nom, octets: 1, le: c.faiteLe }; return derniere; },
    derniere: async () => derniere,
    choisir: async () => (choix === null ? null : ouvrir(choix)),
    demandee: async () => { const nom = attendues.shift(); return nom === undefined ? null : ouvrir(nom); },
    surDemande: (f) => { ecoutes.add(f); return () => { ecoutes.delete(f); }; },
    restaurer: async (ref) => {
      const c = ouvertes.get(ref); if (!c) throw new ErreurStockage("introuvable", "Cette copie n'est plus ouverte. Choisissez-la de nouveau.");
      connues.add(empreinte(c)); await remplacer(c);
    },
    annulerRestauration: async () => { const c = avant === null ? undefined : gardes.get(avant); if (!c) return false; await remplacer(c); return true; },
    etats: async () => [...gardes].reverse().map(([ref, c]): EtatGarde => ({ ref, gardeLe: c.faiteLe, octets: 1, dernier: ref === avant, dansUneCopie: connues.has(empreinte(c)), resume: resumer(c) })),
    remettreEtat: async (ref) => { const c = gardes.get(ref); if (!c) throw new ErreurStockage("introuvable", "Ces données gardées n'existent plus."); await remplacer(c); },
    oublierEtat: async (ref) => { if (!gardes.delete(ref)) throw new ErreurStockage("introuvable", "Ces données gardées n'existent plus."); if (avant === ref) avant = null; },
    preparerDossierAncien: async (annees) => (choix === null ? null : { nom: choix, crees: annees.length * 2 }),
    gestes: {
      choisir: async (nom) => { choix = nom; },
      doubleCliquer: async (nom) => { attendues.push(nom); for (const f of ecoutes) f(); },
      deposer: async (nom, genre) => { cle.set(nom, genre); }
    }
  };
}
