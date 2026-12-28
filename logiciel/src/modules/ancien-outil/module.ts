import { decrire, SANS_REGLAGE } from "../contrat.ts";

export default decrire({
  id: "ancien-outil",
  nom: "Reprise de l'ancien outil",
  famille: "justificatif",
  presentation: {
    couleur: "#ffd76b",
    picto: '<rect x="10" y="38" width="58" height="30" rx="8" fill="#fff"/><path d="M39 8v36M26 32l13 13 13-13" stroke="#201b2e" stroke-width="7" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
    resume: "Faire venir les données saisies dans l'ancien outil en ligne.",
    pour: "Celles qui ont utilisé l'ancien outil AB'assmat.",
    inutile: "Celles qui commencent avec ce logiciel.",
    etapes: ["Dans l'ancien outil, télécharger la copie.", "Choisir ce fichier ici.", "Comparer les montants, puis confirmer."],
    exemple: "Une copie de 2026 avec 12 mois : les 12 mois arrivent ici, et l'ancien outil ne change pas.",
    effet: { court: "Ajoute des mois à déclarer", detail: "Les mois repris comptent comme s'ils étaient saisis ici. Activer ou désactiver ce module ne change rien." },
    ou: ["Première ouverture", "Paramètres, « Sauvegarde et reprise »"],
    captures: [
      { nom: "reprise", legende: "Le choix des fichiers", page: "parametres", gestes: ["Logiciel", "Reprendre l'ancien outil"], cadre: "dialog[open]" }
    ],
    sources: []
  },
  mots: ["Reprendre l'ancien outil", "données de l'ancien outil"],
  reglages: SANS_REGLAGE
});
