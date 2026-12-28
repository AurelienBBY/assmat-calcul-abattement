/** Déclarer, rouvrir, clôturer des mois sans activité. Rien n'est annoncé avant d'être sur l'ordinateur. */
import { declarerAnnee, preciserAnnee, rouvrirAnnee } from "../../core/annee.ts";
import type { Annee, Mois } from "../../core/modele.ts";
import { tableau, type MessageBref } from "../composants/messages.svelte.ts";
import type { Etat } from "../etat.svelte.ts";
import { bareme, moisSansActivite, reglages } from "./lecture.ts";

const echecs = new Map<string, MessageBref>();
/** Une réussite retire l'erreur restée affichée pour le même geste. */
async function suivre(etat: Etat, geste: string, ecriture: Promise<boolean>): Promise<boolean> {
  const fait = await ecriture, ancien = echecs.get(geste);
  if (ancien && fait) { echecs.delete(geste); tableau.fermer(ancien); }
  if (!fait && etat.message?.genre === "erreur") echecs.set(geste, etat.message);
  return fait;
}
const trier = (l: readonly Annee[]): Annee[] => [...l].sort((a, b) => a.annee - b.annee);
function garder(etat: Etat, a: Annee): Promise<boolean> {
  const d = etat.dossier;
  // Un « Annuler » plus ancien ne s'applique plus à une année qui vient de changer d'état.
  if (etat.message?.action) etat.message = null;
  return suivre(etat, `annee ${a.annee}`, etat.enregistrer({ ...d, annees: trier([...d.annees.filter((x) => x.annee !== a.annee), a]) }, (s) => s.ecrireAnnee(a)));
}
/** Faux si la déclaration est refusée ou n'a pas pu être enregistrée. */
export async function declarer(etat: Etat, annee: number): Promise<boolean> {
  const r = declarerAnnee(etat.dossier.mois, reglages(etat, annee), etat.contexte, bareme(etat));
  if (r.etat === "refuse") { etat.message = { texte: "Il manque encore quelque chose : l'année n'a pas été marquée comme déclarée." }; return false; }
  return garder(etat, r.annee);
}
export const rouvrir = (etat: Etat, annee: number): Promise<boolean> => garder(etat, rouvrirAnnee(reglages(etat, annee), etat.contexte.maintenant));

/** Employeur ou déclarant de cette année-là, quand ils ne sont pas ceux d'aujourd'hui. */
export const preciser = (etat: Etat, annee: number, r: Parameters<typeof preciserAnnee>[1]): Promise<boolean> => garder(etat, preciserAnnee(reglages(etat, annee), r, etat.contexte.maintenant));

export async function cloturerSansActivite(etat: Etat, annee: number): Promise<number> {
  const neufs = moisSansActivite(etat, annee), d = etat.dossier, cles = new Set(neufs.map((m) => m.mois));
  if (!neufs.length) return 0;
  if (etat.message?.action) etat.message = null;
  const mois: Mois[] = [...d.mois.filter((m) => m.annee !== annee || !cles.has(m.mois)), ...neufs].sort((a, b) => a.annee - b.annee || a.mois - b.mois);
  return (await suivre(etat, `sans activite ${annee}`, etat.enregistrer({ ...d, mois }, (s) => s.ecrireEnsemble({ mois: neufs })))) ? neufs.length : 0;
}
