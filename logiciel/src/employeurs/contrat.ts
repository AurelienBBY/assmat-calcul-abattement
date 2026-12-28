/**
 * Une fiche employeur : des réponses toutes prêtes, sans aucun calcul. Un fichier par employeur, à copier et à remplir (docs/contribuer.md).
 * Elle ne change jamais l'abattement : seulement les cases à remplir, les noms lus sur la fiche de paie et les modules proposés.
 * Le dépôt est public : aucun document interne, aucune donnée personnelle.
 */
import type { Json } from "../core/modele.ts";

export interface FicheEmployeur {
  /** Nom du dossier ou du fichier : lettres minuscules, chiffres et tirets. Ne change plus une fois livré. */
  readonly id: string;
  readonly nom: string;
  readonly type: "collectivite" | "parents";
  /** null : pas encore vérifié sur une vraie fiche de paie ; l'écran le dit et pose la question. */
  readonly indemnites: "a-part" | "comprises" | null;
  /** Mots écrits sur la fiche de paie. `aide` : où les trouver. */
  readonly lignes: {
    readonly netImposable: { readonly nom: string; readonly aide: string };
    /** `surLaFiche` : les lignes à additionner, telles qu'elles sont écrites sur la fiche de paie. */
    readonly indemnites: { readonly nom: string; readonly aide: string; readonly surLaFiche: readonly [string, ...string[]] };
  };
  /** Mot de cet employeur pour un accueil ponctuel : « relais » donne « Accueil relais ». Absent : « Accueil ponctuel ». */
  readonly motPonctuel?: string;
  /** Proposés d'un coup au choix de cet employeur, jamais activés sans le dire. */
  readonly modules: readonly { readonly id: string; readonly reglages?: Json }[];
  /** D'où viennent ces règles, et quand elles ont été vérifiées (AAAA-MM-JJ). null : « à vérifier » à l'écran. */
  readonly source: { readonly texte: string; readonly adresse: string | null };
  readonly verifieLe: string | null;
}
