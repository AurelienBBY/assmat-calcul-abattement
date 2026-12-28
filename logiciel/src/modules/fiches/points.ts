import { cleMois } from "../../core/modele.ts";
import type { PointAffiche } from "../../ui/accueil/lecture.ts";
import type { Etat } from "../../ui/etat.svelte.ts";
import { majuscule, moisAnnee } from "../../ui/formats.ts";
import { fichesManquantes } from "./calcul.ts";

const MAX = 2;
/** Deux mois en détail, trois s'il n'en reste qu'un de plus, puis une ligne pour les autres. */
export function points(etat: Etat): PointAffiche[] {
  const l = fichesManquantes(etat.dossier.mois, etat.dossier.annees, etat.photos), montres = l.length === MAX + 1 ? MAX + 1 : MAX, autres = l[montres];
  const out = l.slice(0, montres).map((p): PointAffiche => ({ cle: `fiche-${cleMois(p.annee, p.mois)}`, titre: majuscule(moisAnnee(p.annee, p.mois)), detail: `Photo de la fiche de présence${p.faces.length === 1 ? `, ${p.faces[0]}` : ""}`, bouton: "Ajouter", aller: () => etat.versAnnee(p.annee, "justificatifs") }));
  if (autres) out.push({ cle: "autres-fiches", titre: `${l.length - montres} autres mois`, detail: "Photo de la fiche de présence", bouton: "Voir", aller: () => etat.versAnnee(autres.annee, "justificatifs") });
  return out;
}
