import { cleMois, dossierVide, type Dossier } from "../core/modele.ts";
import { ErreurStockage, PHOTO_MAX, type Face, type InfoPhoto, type Stockage } from "./contrat.ts";

const copie = <T>(x: T): T => structuredClone(x);
export const typePhoto = (o: Uint8Array): InfoPhoto["type"] | null =>
  o[0] === 0xff && o[1] === 0xd8 && o[2] === 0xff ? "image/jpeg" : [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => o[i] === v) ? "image/png" : null;

/** Tout reste en mémoire : pour construire les écrans et pour les tests. */
export function stockageMemoire(depart: Dossier = dossierVide()): Stockage {
  let d = copie(depart);
  const photos = new Map<string, { info: InfoPhoto; contenu: Uint8Array }>();
  const cle = (a: number, m: number, f: Face) => `${cleMois(a, m)}-${f}`;
  const poser = <T>(l: readonly T[], x: T, id: (t: T) => string | number): T[] => { const i = l.findIndex((y) => id(y) === id(x)), n = [...l]; if (i < 0) n.push(copie(x)); else n[i] = copie(x); return n; };
  const ensemble: Stockage["ecrireEnsemble"] = async (l) => {
    let n = d;
    for (const e of l.enfants ?? []) n = { ...n, enfants: poser(n.enfants, e, (x) => x.id) };
    for (const a of l.absences ?? []) n = { ...n, absences: poser(n.absences, a, (x) => x.id) };
    for (const a of l.annees ?? []) n = { ...n, annees: poser(n.annees, a, (x) => x.annee).sort((x, y) => x.annee - y.annee) };
    for (const m of l.mois ?? []) n = { ...n, mois: poser(n.mois, m, (x) => cleMois(x.annee, x.mois)).sort((x, y) => x.annee - y.annee || x.mois - y.mois) };
    d = n;
  };
  return {
    lireDossier: async () => copie(d),
    ecrireIdentite: async (i) => { d = { ...d, prenom: i.prenom, nom: i.nom, employeur: i.employeur }; },
    ecrireReglages: async (r) => { d = { ...d, reglages: copie(r) }; },
    ecrireSmicAjoutes: async (l) => { d = { ...d, smicAjoutes: copie(l) }; },
    ecrireEnfant: (e) => ensemble({ enfants: [e] }),
    ecrireAbsence: (a) => ensemble({ absences: [a] }),
    ecrireAnnee: (a) => ensemble({ annees: [a] }),
    ecrireMois: (m) => ensemble({ mois: [m] }),
    ecrireEnsemble: ensemble,
    remplacerDossier: async (n) => { d = copie(n); },
    ecrirePhoto: async (annee, mois, face, contenu, modifieLe) => {
      const type = typePhoto(contenu);
      if (!type) throw new ErreurStockage("photo-refusee", "Ce fichier n'est pas une photo JPEG ou PNG.");
      if (contenu.length > PHOTO_MAX) throw new ErreurStockage("photo-refusee", "Cette photo est trop lourde.");
      const info: InfoPhoto = { annee, mois, face, type, octets: contenu.length, modifieLe };
      photos.set(cle(annee, mois, face), { info, contenu: contenu.slice() }); return info;
    },
    lirePhoto: async (a, m, f) => { const p = photos.get(cle(a, m, f)); if (!p) throw new ErreurStockage("introuvable", "Cette photo n'existe pas."); return p.contenu.slice(); },
    supprimerPhoto: async (a, m, f) => { photos.delete(cle(a, m, f)); },
    listerPhotos: async () => [...photos.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, p]) => copie(p.info))
  };
}
