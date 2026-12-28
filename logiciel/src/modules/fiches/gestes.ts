/**
 * Ajouter, tourner, supprimer une photo. Le mois et la face sont fixés au départ : la fenêtre peut être fermée et le mois changé
 * pendant la préparation. Une photo refusée lève `PhotoRefusee` ; un échec d'enregistrement est affiché par `etat`.
 */
import { estDeclaree } from "../../core/contexte.ts";
import type { Face, InfoPhoto } from "../../stockage/contrat.ts";
import type { Etat } from "../../ui/etat.svelte.ts";
import { de, majuscule, moisAnnee } from "../../ui/formats.ts";
import { PhotoRefusee, pivoter, preparer } from "../../ui/photo.ts";

export interface Lieu { readonly etat: Etat; readonly annee: number; readonly mois: number; readonly face: Face }
const infoDe = (l: Lieu): InfoPhoto | null => l.etat.photos.find((p) => p.annee === l.annee && p.mois === l.mois && p.face === l.face) ?? null;
/** « Recto de décembre 2026 » : le message peut arriver alors qu'un autre mois est affiché. */
export const nomDuLieu = (l: Lieu): string => `${majuscule(l.face)} ${de(moisAnnee(l.annee, l.mois))}`;

/** Remet l'ancienne photo, sauf si une autre a pris sa place entre-temps. */
function annulation(l: Lieu, avant: Uint8Array): { texte: string; faire: () => void } {
  const laissee = infoDe(l)?.modifieLe;
  return { texte: "Annuler", faire: () => {
    void l.etat.gestePhoto(l.annee, l.mois, l.face, async () => {
      if (estDeclaree(l.etat.dossier.annees, l.annee) || infoDe(l)?.modifieLe !== laissee) { l.etat.message = { texte: "La fiche a changé depuis : photo non remise." }; return; }
      if (await l.etat.ecrirePhoto(l.annee, l.mois, l.face, avant)) l.etat.message = { texte: `${nomDuLieu(l)} remis.` };
    });
  } };
}
/** Contenu actuel, pour pouvoir annuler. « impossible » : la photo ne se lit plus alors qu'elle était affichée ; on n'efface pas. */
async function garder(l: Lieu, illisible: boolean): Promise<Uint8Array | null | "impossible"> {
  if (!infoDe(l) || illisible) return null;
  return await l.etat.lirePhoto(l.annee, l.mois, l.face) ?? "impossible";
}

/** `illisible` : la photo actuelle n'a pas pu être affichée, la remplacer reste permis. */
export const ajouterPhoto = (l: Lieu, fichier: Blob, illisible: boolean): Promise<void> => l.etat.gestePhoto(l.annee, l.mois, l.face, async (depasse) => {
  if (depasse()) return;
  let contenu: Uint8Array;
  try { contenu = await preparer(fichier); } catch (e) { if (e instanceof PhotoRefusee && depasse()) return; throw e; }
  if (depasse()) return;
  const avant = await garder(l, illisible);
  if (avant === "impossible" || depasse() || !await l.etat.ecrirePhoto(l.annee, l.mois, l.face, contenu)) return;
  l.etat.message = avant ? { texte: `${nomDuLieu(l)} remplacé.`, action: annulation(l, avant) } : { texte: `${nomDuLieu(l)} ajouté.` };
});
export const tournerPhoto = (l: Lieu): Promise<void> => l.etat.gestePhoto(l.annee, l.mois, l.face, async () => {
  const i = infoDe(l), o = i && await l.etat.lirePhoto(l.annee, l.mois, l.face);
  if (i && o) await l.etat.ecrirePhoto(l.annee, l.mois, l.face, await pivoter(o, i.type));
});
export const supprimerPhoto = (l: Lieu, illisible: boolean): Promise<void> => l.etat.gestePhoto(l.annee, l.mois, l.face, async () => {
  const avant = await garder(l, illisible);
  if (avant === "impossible" || !await l.etat.supprimerPhoto(l.annee, l.mois, l.face)) return;
  l.etat.message = { texte: `${nomDuLieu(l)} supprimé.`, ...(avant ? { action: annulation(l, avant) } : {}) };
});
