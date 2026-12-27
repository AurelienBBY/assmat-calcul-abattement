/**
 * Ce qui a été ajouté ou changé dans l'exemple. Il est fabriqué à partir d'une seule date, notée dans tous ses éléments : on le refait et
 * on compare. Vide : intact. Au moindre doute, il compte comme modifié.
 */
import { identique, moisVide, vivants } from "../../core/contexte.ts";
import type { Dossier } from "../../core/modele.ts";
import { preremplir } from "../../core/mois.ts";
import { lireDate } from "../../core/types.ts";
import { dossierExemple } from "../../exemple/exemple.ts";
import { pluriel } from "../formats.ts";
import { plages } from "../parametres/effets.ts";
import { enumerer } from "../parametres/enfant.ts";

function origine(d: Dossier): { readonly exemple: Dossier; readonly jour: NonNullable<ReturnType<typeof lireDate>> } | null {
  const dates = [...d.enfants, ...d.absences, ...d.annees, ...d.mois].map((x) => x.modifieLe).filter((t) => t.endsWith("T08:00:00.000Z")).sort(), jour = lireDate(dates[0]?.slice(0, 10) ?? "");
  try { return jour ? { exemple: dossierExemple(jour), jour } : null; } catch { return null; } // une autre version du logiciel fabriquait un autre exemple
}
/** Sans la date de modification : un changement annulé rend l'exemple intact. */
const pareil = <T extends { readonly modifieLe: string }>(a: T, b: T | undefined): boolean => b !== undefined && identique({ ...a, modifieLe: "" }, { ...b, modifieLe: "" });

export function changements(d: Dossier, photos: number): string[] {
  const o = origine(d); if (!o) return ["Des données ont été changées"];
  const { exemple, jour } = o, l: string[] = [], enfants = vivants(d.enfants), mots = (n: number, un: string, plusieurs: string, noms: readonly string[]): void => { if (n) l.push(`${n > 1 ? plusieurs : un} : ${enumerer(noms)}`); };
  if (["prenom", "nom", "employeur"].some((k) => d[k as "prenom"] !== exemple[k as "prenom"])) l.push(`Nom : ${[`${d.prenom} ${d.nom}`.trim(), d.employeur].filter(Boolean).join(", ") || "effacé"}`);
  const ajoutes = enfants.filter((e) => !exemple.enfants.some((x) => x.id === e.id)), changes = enfants.flatMap((e) => { const x = exemple.enfants.find((y) => y.id === e.id); return x && !pareil(e, x) ? [x.prenom === e.prenom ? e.prenom : `${e.prenom} (${x.prenom} dans l'exemple)`] : []; }), retires = exemple.enfants.filter((x) => !enfants.some((e) => e.id === x.id));
  mots(ajoutes.length, "Enfant ajouté", "Enfants ajoutés", ajoutes.map((e) => e.prenom)); mots(changes.length, "Enfant modifié", "Enfants modifiés", changes); mots(retires.length, "Enfant retiré", "Enfants retirés", retires.map((e) => e.prenom));
  const absences = vivants(d.absences); if (absences.length !== exemple.absences.length || absences.some((a) => !pareil(a, exemple.absences.find((x) => x.id === a.id)))) l.push("Absences de l'assistante maternelle");
  // Un mois ouvert par le logiciel se préremplit tout seul : ce n'est pas une saisie.
  const mois = vivants(d.mois), ctx = { ...exemple, aujourdhui: jour, maintenant: "" }, cle = (m: { annee: number; mois: number }): number => m.annee * 12 + m.mois;
  const touches = [...mois.filter((m) => !pareil(m, exemple.mois.find((x) => cle(x) === cle(m)) ?? preremplir(moisVide(m.annee, m.mois, ""), ctx))), ...exemple.mois.filter((x) => !mois.some((m) => cle(m) === cle(x)))];
  mots(touches.length, "Mois modifié", "Mois modifiés", plages(touches));
  if (d.smicAjoutes.length || vivants(d.annees).length !== exemple.annees.length || vivants(d.annees).some((a) => !pareil(a, exemple.annees.find((x) => x.annee === a.annee)))) l.push("SMIC, repas ou années");
  if (photos) l.push(pluriel(photos, "photo de fiche", "photos de fiches"));
  return l;
}
