import type { Dossier } from "../core/modele.ts";
import { ErreurStockage, type InfoPhoto, type Stockage } from "./contrat.ts";
import type { CopieFaite, Copies, ResumeCopie } from "./copies.ts";

interface Contenu { readonly faiteLe: string; readonly dossier: Dossier; readonly base: Dossier | null; readonly photos: readonly { readonly info: InfoPhoto; readonly contenu: Uint8Array }[] }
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
  let choix: string | null = "Copie.abbmat", derniere: CopieFaite | null = null, attendue: string | null = null, avant: Contenu | null = null;
  const lire = async (): Promise<Contenu> => {
    const [dossier, base, infos] = [await s.lireDossier(), await s.lireBaseReprise(), await s.listerPhotos()], photos: Contenu["photos"][number][] = [];
    for (const info of infos) photos.push({ info, contenu: await s.lirePhoto(info.annee, info.mois, info.face) });
    return { faiteLe: horloge().toISOString(), dossier, base, photos };
  };
  const poser = async (c: Contenu): Promise<void> => {
    await (c.base ? s.enregistrerReprise(c.dossier, c.base) : s.remplacerDossier(c.dossier));
    for (const p of await s.listerPhotos()) await s.supprimerPhoto(p.annee, p.mois, p.face);
    for (const { info: i, contenu } of c.photos) await s.ecrirePhoto(i.annee, i.mois, i.face, contenu, i.modifieLe);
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
  return {
    faire: async () => { if (choix === null) return null; const nom = avecExtension(choix), c = await lire(); cle.set(nom, c); derniere = { nomFichier: nom, octets: 1, le: c.faiteLe }; return derniere; },
    derniere: async () => derniere,
    choisir: async () => (choix === null ? null : ouvrir(choix)),
    demandee: async () => { const nom = attendue; attendue = null; return nom === null ? null : ouvrir(nom); },
    surDemande: (f) => { ecoutes.add(f); return () => { ecoutes.delete(f); }; },
    restaurer: async (ref) => {
      const c = ouvertes.get(ref); if (!c) throw new ErreurStockage("introuvable", "Cette copie n'est plus ouverte. Choisissez-la de nouveau.");
      const ici = await lire().catch(() => null); await poser(c); avant = ici;
    },
    annulerRestauration: async () => { const c = avant; if (!c) return false; avant = await lire(); await poser(c); return true; },
    gestes: {
      choisir: async (nom) => { choix = nom; },
      doubleCliquer: async (nom) => { attendue = nom; for (const f of ecoutes) f(); },
      deposer: async (nom, genre) => { cle.set(nom, genre); }
    }
  };
}
