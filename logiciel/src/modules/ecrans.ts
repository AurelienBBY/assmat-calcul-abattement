/** Endroits où un module peut ajouter un écran. Un endroit absent : rien n'y apparaît. Un écran qui plante est remplacé par une phrase, le reste de la page continue. */
import type { Component } from "svelte";
import type { Contexte } from "../core/contexte.ts";
import type { Creneau, Jour, Mois } from "../core/modele.ts";
import type { Bloc } from "../core/documents.ts";
import type { DateIso, Minutes } from "../core/types.ts";
import type { PointAffiche } from "../ui/accueil/lecture.ts";
import type { NomIcone } from "../ui/composants/index.ts";
import type { Etat } from "../ui/etat.svelte.ts";
import type { MoisOuvert } from "../ui/saisie/ouvert.svelte.ts";

type DuMois = { ouvert: MoisOuvert };
type DeLAnnee = { etat: Etat; annee: number };
/** Composants, par endroit : le nom de la clé et ce que chacun reçoit. Affichés par `src/ui/modules/Place.svelte`. */
export interface Endroits {
  /** Boutons au-dessus des présences. */
  readonly outils: DuMois;
  /** Dans la fiche du jour, après les enfants. */
  readonly jour: DuMois & { date: DateIso };
  /** Total sous les présences du mois. */
  readonly totaux: DuMois;
  /** Encart de l'étape Bilan, à part de l'abattement. */
  readonly bilan: DuMois;
  /** Page Années, sous les mois. */
  readonly annee: DeLAnnee;
  /** Page Années, partie Justificatifs. */
  readonly justificatifs: DeLAnnee;
  /** Paramètres, « Sauvegarde et reprise ». */
  readonly parametres: { etat: Etat };
  /** Réglages, sur la page du module et nulle part ailleurs. */
  readonly reglages: { etat: Etat };
}

/** Façon de saisir : remplace le tableau quand elle est choisie. */
export interface VueModule {
  readonly texte: string;
  readonly Ecran: Component<DuMois>;
  /** Ce que la vue montre en une fois. « semaine » : les présences s'y relisent semaine par semaine. « jour » : « Ajouter » propose le jour affiché. */
  readonly montre?: "semaine" | "jour";
}

/**
 * Horaires d'un jour qui ne sont pas ceux d'un enfant (une réunion). Le module dit où ils sont et comment les changer ; le tableau, la semaine et
 * la fiche du jour les montrent tous de la même façon. Ces fonctions ne changent rien d'autre dans le mois.
 */
export interface HorairesModule {
  /** « Réunion » */
  readonly nom: string;
  /** Noms des deux heures : « Début », « Fin ». */
  readonly bornes: readonly [string, string];
  /** Heures proposées dans une ligne vide. */
  readonly propose: Creneau;
  readonly phrases: { readonly ajouter: string; readonly ajoute: string; readonly retirer: string; readonly retire: string; readonly inverse: string };
  readonly lire: (j: Jour) => readonly Creneau[];
  readonly ajouter: (m: Mois, ctx: Contexte, date: DateIso) => Mois;
  readonly changer: (m: Mois, ctx: Contexte, date: DateIso, rang: number, champ: keyof Creneau, heure: Minutes | null) => Mois;
  readonly retirer: (m: Mois, ctx: Contexte, date: DateIso, rang: number) => Mois;
}

/** Résultat d'un jour, montré à côté du jour dans toutes les vues. `court` : case du tableau ; `moyen` : en-tête de la semaine ; `long` : lu à voix haute ; `fiche` : fiche du jour. Vide : rien n'est montré. */
export interface Note { readonly court: string; readonly moyen: string; readonly long: string; readonly fiche: string }
export interface NotesModule {
  readonly titre: string;
  /** Dans la fiche d'un jour sans note. */
  readonly sans: string;
  readonly du: (ouvert: MoisOuvert) => ReadonlyMap<DateIso, Note>;
}

/**
 * Écrans de la base qu'une situation ouvre : ils servent au calcul, donc restent dans la base, mais ne se montrent qu'avec elle.
 * La base demande `etat.modules.permet("week-end")`, sans savoir quel module répond.
 */
export type Permission = "week-end" | "salaire-majore" | "repas-fournis" | "relais";

/** Ce que le module ajoute aux documents (PDF et tableur). Liste vide : rien. Jamais dans la page des montants à déclarer. */
export interface DocumentsModule {
  readonly mois?: (etat: Etat, annee: number, mois: number) => readonly Bloc[];
  readonly annee?: (etat: Etat, annee: number) => readonly Bloc[];
  /** Dossier à montrer en cas de contrôle : seulement ce qui justifie l'abattement. */
  readonly dossier?: (etat: Etat, annee: number) => readonly Bloc[];
}

export type EcransModule = { readonly [K in keyof Endroits]?: Component<Endroits[K]> } & {
  readonly permet?: readonly Permission[];
  readonly vue?: VueModule;
  readonly horaires?: HorairesModule;
  readonly notes?: NotesModule;
  readonly documents?: DocumentsModule;
  /** Points de l'accueil, toujours facultatifs : un module ne bloque jamais une déclaration. */
  readonly points?: (etat: Etat) => readonly PointAffiche[];
  /** Fenêtre ouverte de partout par `etat.fenetre = "module:<identifiant>"`. Toujours montée : elle peut suivre l'ouverture du logiciel. */
  readonly fenetre?: Component<{ etat: Etat; ouverte: boolean; onfermer: () => void }>;
  /** Proposé à la première ouverture, même éteint : ouvre `fenetre`. Seulement pour faire entrer des données déjà saisies ailleurs. */
  readonly ouverture?: { readonly icone: NomIcone; readonly titre: string; readonly detail: string };
};
