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
    couleur: "#ff9d86",
    picto: '<circle cx="39" cy="36" r="17" fill="#fff"/><path d="M39 6v8M39 58v8M9 36h8M61 36h8M18 15l6 6M54 51l6 6M60 15l-6 6M24 51l-6 6" stroke="#201b2e" stroke-width="6" stroke-linecap="round"/>',
    resume: "Accueillir des enfants le samedi ou le dimanche.",
    pour: "Les accueils réguliers ou occasionnels le week-end.",
    inutile: "L'accueil du lundi au vendredi seulement. Une simple réunion un samedi n'en a pas besoin.",
    etapes: [
      "Accueil régulier : ajouter le samedi ou le dimanche aux horaires habituels de l'enfant.",
      "Accueil occasionnel : noter les heures du jour concerné, dans la saisie du mois.",
      "Ces jours se relisent avec les autres et comptent dans l'abattement comme eux."
    ],
    exemple: "Un samedi de 9 h à 14 h, soit 5 heures, compte pour 5/8 de l'abattement d'une journée.",
    ou: ["Horaires des enfants", "Saisie du mois", "Congés et absences : les week-ends travaillés sont compris"],
    captures: [
      { nom: "tableau", legende: "Le samedi et le dimanche dans le tableau du mois.", page: "saisie", etape: "presences", vue: "tableau", cadre: ".defile" },
      { nom: "horaires", legende: "Les horaires habituels, du lundi au dimanche.", page: "parametres", gestes: ["Enfants accueillis", "Changer les horaires de Tom"], cadre: "dialog[open]" }
    ],
    sources: SOURCES
  },
  mots: ["Samedi", "samedi"],
  reglages: SANS_REGLAGE,
  utilise: (d) => {
    const attendus = vivants(d.enfants).filter((e) => e.horaires.some((h) => [h.semaine[5], h.semaine[6]].some((c) => c && !creneauVide(c))));
    if (attendus.length) return `horaires habituels le week-end pour ${prenoms(attendus)}`;
    const n = joursParAnnee(d, (_, date) => estWeekend(date))[0]; if (!n) return null;
    const samedis = n.jours.filter((x) => jourSemaine(x) === 5).length, dimanches = n.jours.length - samedis, mot = (k: number, un: string): string => (k ? `${k} ${un}${k > 1 ? "s" : ""}` : "");
    return `${[mot(samedis, "samedi"), mot(dimanches, "dimanche")].filter(Boolean).join(" et ")} ${n.jours.length > 1 ? "saisis" : "saisi"} en ${n.annee}`;
  }
});
