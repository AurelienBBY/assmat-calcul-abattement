/** Une phrase claire pour chaque refus d'une période, et le champ à corriger. */
import type { Refus } from "../../../core/absences.ts";
import { majuscule, moisAnnee } from "../../formats.ts";

export type ChampFautif = "du" | "au" | "prenom" | "depart" | null;
export interface Faute { readonly champ: ChampFautif; readonly texte: string }

/** `prenom` : enfant concerné. `en` : « en relais » ou « en accueil ponctuel », selon l'employeur. */
export function expliquer(r: Refus, x: { readonly prenom?: string | undefined; readonly en?: string } = {}): Faute {
  if (r.raison === "verrouille") {
    const annee = r.date.slice(0, 4);
    return { champ: null, texte: r.verrou === "annee-declaree" ? `La période touche ${annee}, une année déclarée. La rouvrir d'abord dans « Années ». Rien n'a été enregistré.`
      : `${majuscule(moisAnnee(Number(annee), Number(r.date.slice(5, 7))))} est clôturé. Le rouvrir d'abord, ou choisir des dates en dehors de ce mois. Rien n'a été enregistré.` };
  }
  const qui = x.prenom?.trim() || "Cet enfant";
  switch (r.raison) {
    case "dates-inversees": return { champ: "au", texte: "Le dernier jour est avant le premier." };
    case "aucun-jour-ouvre": return { champ: "du", texte: "Ces dates ne contiennent aucun jour de travail (week-end ou jour férié)." };
    case "deja-absente": return { champ: "du", texte: "Une absence est déjà notée à ces dates. La retirer d'abord dans « Absences de l'année »." };
    case "horaire-invalide": return { champ: "depart", texte: "L'heure de départ doit être après l'heure d'arrivée." };
    case "prenom-manquant": return { champ: "prenom", texte: "Indiquer le prénom." };
    case "periode-trop-longue": return { champ: "au", texte: "Période trop longue pour un accueil de quelques jours : ajouter plutôt l'enfant dans les Paramètres." };
    case "aucun-jour-concerne": return { champ: "du", texte: `Aucun jour à noter : ${qui} n'a pas d'accueil à ces dates, ou l'assistante maternelle est absente.` };
    case "deja-note": return { champ: "prenom", texte: `${qui} est déjà ${x.en ?? "en accueil ponctuel"} tous ces jours-là.` };
  }
}
