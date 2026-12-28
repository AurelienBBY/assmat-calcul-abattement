/** Première ouverture : de l'employeur et des modules cochés aux réglages enregistrés à la fin. */
import type { Dossier, Json } from "../../core/modele.ts";
import { avecModules, employeurDe, modulesProposes, type ReponseEmployeur } from "../../employeurs/choix.ts";
import { estNomme, ficheDe } from "../../employeurs/liste.ts";
import type { Module } from "../../modules/contrat.ts";
import type { Brouillon } from "./brouillon.ts";

const connus = (l: readonly Module[]): string[] => l.map((m) => m.id);
/** Un autre employeur : ses modules sont cochés, ceux que le précédent avait fait cocher ne le sont plus. Le nom écrit à la main reste. */
export function choisirEmployeur(b: Brouillon, employe: ReponseEmployeur, liste: readonly Module[]): Partial<Brouillon> {
  if (employe.choix === b.employe.choix) return { employe };
  const avant = ficheDe(b.employe.choix), apres = ficheDe(employe.choix), retires = modulesProposes(b.employe.choix, connus(liste), []), restent = b.modules.filter((id) => !retires.includes(id));
  const nommee = (f: typeof apres): string => (f && estNomme(f) ? f.nom : ""), libre = b.employeur.trim() === "" || b.employeur === nommee(avant);
  return { employe, modules: [...restent, ...modulesProposes(employe.choix, connus(liste), restent)], ...(libre ? { employeur: nommee(apres) } : {}) };
}
/** La première façon de saisir cochée ; null : le tableau. */
export const vueChoisie = (b: Brouillon, liste: readonly Module[]): string | null => b.modules.find((id) => liste.some((m) => m.id === id && m.famille === "saisie")) ?? null;
/** Ce que la fin de la première ouverture ajoute au dossier. */
export function reglagesOuverts(b: Brouillon, d: Dossier, liste: readonly Module[]): Pick<Dossier, "ficheEmployeur" | "modules" | "reglages"> {
  const depart = (id: string): Json => liste.find((m) => m.id === id)?.reglages.depart ?? null, ids = connus(liste).filter((id) => b.modules.includes(id));
  return { ficheEmployeur: employeurDe(b.employe), modules: avecModules(d.modules, ids, employeurDe(b.employe).fiche, depart), reglages: { ...d.reglages, vueSaisie: vueChoisie(b, liste) ?? d.reglages.vueSaisie } };
}
