/** Mots pour montrer un écart entre les données d'ici et l'ancien outil. */
import type { Ecart } from "../../../bascule/fusion.ts";
import { enfantParId } from "../../../core/contexte.ts";
import type { Creneau, Dossier, Enfant, Mois } from "../../../core/modele.ts";
import { dateComplete, heure, majuscule, moisAnnee, montant, pluriel } from "../../formats.ts";

const JOURS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi"];
const creneau = (c: Creneau | null): string => (c ? `${c.arrivee === null ? "?" : heure(c.arrivee)}–${c.depart === null ? "?" : heure(c.depart)}` : "");
function semaine(s: Enfant["horaires"][number]["semaine"]): string {
  const groupes: { jours: string[]; texte: string }[] = [];
  for (const [i, c] of s.entries()) { const texte = creneau(c), g = groupes.find((x) => x.texte === texte); if (!texte) continue; if (g) g.jours.push(JOURS[i] ?? ""); else groupes.push({ jours: [JOURS[i] ?? ""], texte }); }
  return groupes.map((g) => (g.jours.length === 5 ? `du lundi au vendredi ${g.texte}` : `${g.jours.join(", ")} ${g.texte}`)).join(" ; ") || "aucun jour";
}
const horaires = (l: Enfant["horaires"]): string => l.map((h) => (h.du ? `À partir du ${dateComplete(h.du)} : ${semaine(h.semaine)}` : majuscule(semaine(h.semaine)))).join(". ") || "Aucun horaire";
function mois(m: Mois | null): string {
  if (!m) return "Aucune saisie";
  if (m.supprimeLe) return "Mois effacé";
  const notes = m.jours.length ? `${pluriel(m.jours.length, "jour noté", "jours notés")}` : "Aucun jour noté", net = m.netImposable === null ? "salaire à saisir" : `net imposable ${montant(m.netImposable)}`, ind = m.indemnites === null ? "" : `, indemnités ${montant(m.indemnites)}`;
  return `${notes}, ${net}${ind}${m.cloture ? ", clôturé" : ""}`;
}
const RAISONS = {
  "annee-declaree": "Année déclarée ici : le mois d'ici est gardé.",
  "mois-cloture": "Ce mois est clôturé ici.",
  "modifie-des-deux-cotes": "Changé des deux côtés.",
  "sans-reference": "Les deux versions sont différentes.",
  "absent-de-l-ancien": "Ce mois n'est plus dans l'ancien outil."
} as const;
const CHAMPS = { prenom: "Prénom", nom: "Nom", employeur: "Employeur", premierJour: "Premier jour", dernierJour: "Dernier jour", horaires: "Horaires habituels" } as const;

export interface EcartEcrit { readonly titre: string; readonly raison: string; readonly ici: string; readonly ancien: string; readonly fige: boolean }
export function ecrire(e: Ecart, d: Dossier): EcartEcrit {
  switch (e.type) {
    case "mois": return { titre: majuscule(moisAnnee(e.annee, e.mois)), raison: RAISONS[e.raison], ici: mois(e.ici), ancien: mois(e.ancien), fige: e.raison === "annee-declaree" };
    case "annee": return { titre: `SMIC saisi à la main, ${e.annee}`, raison: "", ici: e.ici === null ? "Aucun" : montant(e.ici), ancien: e.ancien === null ? "Aucun" : montant(e.ancien), fige: false };
    case "identite": return { titre: CHAMPS[e.champ], raison: "", ici: e.ici || "Vide", ancien: e.ancien || "Vide", fige: false };
    case "enfant": {
      const titre = `${enfantParId(d.enfants, e.enfant)?.prenom ?? "Enfant"} : ${CHAMPS[e.champ].toLowerCase()}`;
      if (e.champ === "horaires") return { titre, raison: "", ici: horaires(e.ici), ancien: horaires(e.ancien), fige: false };
      if (e.champ === "prenom") return { titre, raison: "", ici: e.ici || "Vide", ancien: e.ancien || "Vide", fige: false };
      return { titre, raison: "", ici: e.ici ? dateComplete(e.ici) : "Aucune date", ancien: e.ancien ? dateComplete(e.ancien) : "Aucune date", fige: false };
    }
  }
}
