/** Tracés 24×24 de la maquette. */
export const ICONES = {
  accueil: "m3 11 9-8 9 8M5 10v10h14V10M10 20v-6h4v6",
  saisie: "M4 20h4L19 9l-4-4L4 16zM13 7l4 4",
  annees: "M5 4h14a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM3 9h18M8 2v4M16 2v4M8 14h3M8 17h6",
  parametres: "M4 7h10M18 7h2M4 17h2M10 17h10M14 7a2 2 0 1 0 4 0 2 2 0 0 0-4 0M6 17a2 2 0 1 0 4 0 2 2 0 0 0-4 0",
  disquette: "M5 3h11l4 4v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM8 3v5h7V3M8 21v-7h8v7",
  precedent: "m15 18-6-6 6-6",
  suivant: "m9 18 6-6-6-6",
  fermer: "M6 6l12 12M18 6 6 18",
  valide: "m5 12 5 5 9-10",
  photo: "M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1zM8.5 13a3.5 3.5 0 1 0 7 0 3.5 3.5 0 0 0-7 0",
  imprimer: "M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v8H6z",
  recevoir: "M12 3v11M8 10l4 4 4-4M4 15v5h16v-5",
  partager: "M12 3v12M8 7l4-4 4 4M8 11H6a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-2",
  ajouter: "M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4zM12 8v8M8 12h8",
  plus: "M12 5v14M5 12h14",
  moins: "M5 12h14",
} as const;
export type NomIcone = keyof typeof ICONES;
