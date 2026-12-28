import { estWeekend, jourSemaine } from "../../core/calendrier.ts";
import { vivants } from "../../core/contexte.ts";
import { creneauVide } from "../../core/horaires.ts";
import { decrire, SANS_REGLAGE } from "../contrat.ts";
import { joursParAnnee, prenoms, SOURCES } from "../usage.ts";

export default decrire({
  id: "week-end",
  nom: "Week-end",
  famille: "situation",
  presentation: {
    resume: "Noter des accueils le samedi et le dimanche.",
    pour: "Les accueils du samedi ou du dimanche, réguliers ou exceptionnels.",
    inutile: "Si tous les accueils ont lieu du lundi au vendredi. Une simple réunion le samedi n'en a pas besoin.",
    etapes: [
      "Activer le module : le samedi et le dimanche apparaissent dans la saisie.",
      "Pour un accueil régulier, indiquer les heures du samedi ou du dimanche dans les horaires de l'enfant.",
      "Pour un accueil exceptionnel, noter les heures du jour concerné, dans la saisie du mois.",
      "Vérifier le mois comme d'habitude : ces jours sont préremplis, relus et comptés avec les autres."
    ],
    exemple: "Un samedi de 9 h à 14 h dure 5 heures. L'abattement de ce jour est donc de 5/8 du forfait d'une journée : 23,46 € avec un SMIC à 12,51 €.",
    ou: ["Paramètres, horaires des enfants", "Saisie, étape Présences", "Absences : les jours de week-end travaillés sont compris dans les congés"],
    captures: [
      { nom: "tableau", legende: "Le samedi et le dimanche dans le tableau du mois.", page: "saisie", etape: "presences", vue: "tableau", cadre: ".defile" },
      { nom: "horaires", legende: "Les horaires habituels, du lundi au dimanche.", page: "parametres", gestes: ["Enfants accueillis", "Changer les horaires de Tom"], cadre: "dialog[open]" }
    ],
    sources: SOURCES
  },
  reglages: SANS_REGLAGE,
  utilise: (d) => {
    const attendus = vivants(d.enfants).filter((e) => e.horaires.some((h) => [h.semaine[5], h.semaine[6]].some((c) => c && !creneauVide(c))));
    if (attendus.length) return `${prenoms(attendus)} : horaires habituels le week-end`;
    const n = joursParAnnee(d, (_, date) => estWeekend(date))[0]; if (!n) return null;
    const samedis = n.jours.filter((x) => jourSemaine(x) === 5).length, dimanches = n.jours.length - samedis, mot = (k: number, un: string): string => (k ? `${k} ${un}${k > 1 ? "s" : ""}` : "");
    return `${[mot(samedis, "samedi"), mot(dimanches, "dimanche")].filter(Boolean).join(" et ")} ${n.jours.length > 1 ? "saisis" : "saisi"} en ${n.annee}`;
  }
});
