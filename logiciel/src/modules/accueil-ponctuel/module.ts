import { decrire, SANS_REGLAGE } from "../contrat.ts";
import { joursParAnnee, SOURCES } from "../usage.ts";

export default decrire({
  id: "accueil-ponctuel",
  nom: "Accueil ponctuel",
  famille: "situation",
  presentation: {
    resume: "Noter un enfant accueilli quelques jours, sans l'ajouter à la liste des enfants.",
    pour: "Un remplacement de collègue, un dépannage, un accueil d'urgence. Certains employeurs disent « accueil relais ».",
    inutile: "Si l'enfant vient régulièrement : l'ajouter plutôt à la liste des enfants, avec ses horaires.",
    etapes: [
      "Dans la saisie du mois, choisir « Ajouter », puis l'accueil ponctuel.",
      "Indiquer le prénom, les dates et les heures.",
      "Corriger au besoin les heures d'une journée, comme pour les autres enfants."
    ],
    exemple: "Un enfant accueilli trois jours de 9 h à 17 h compte pour trois journées entières d'abattement, comme un enfant habituel.",
    ou: ["Saisie, bouton « Ajouter »", "Fiche d'une journée", "Détail de l'abattement, sur une ligne à part"],
    captures: [{ nom: "ajout", legende: "Un prénom, des dates et des heures.", page: "saisie", etape: "presences", gestes: ["Ajouter", "Accueil relais Enfant accueilli quelques jours"], cadre: "dialog[open]" }],
    sources: SOURCES
  },
  reglages: SANS_REGLAGE,
  utilise: (d) => { const n = joursParAnnee(d, (p) => p.qui.type === "relais")[0]; return n ? `${n.jours.length} ${n.jours.length > 1 ? "jours notés" : "jour noté"} en ${n.annee}` : null; }
});
