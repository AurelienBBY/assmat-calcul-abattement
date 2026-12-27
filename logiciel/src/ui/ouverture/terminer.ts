/** Ce que la première ouverture enregistre, en une seule fois. */
import { moisVide, type Contexte } from "../../core/contexte.ts";
import type { Dossier, Mois } from "../../core/modele.ts";
import { preremplir } from "../../core/mois.ts";
import type { Id } from "../../core/types.ts";
import { creerEnfant } from "../parametres/enfant.ts";
import { moisPossibles, type Brouillon } from "./brouillon.ts";

export const departDe = (b: Brouillon, aujourdhui: Contexte["aujourdhui"]): string => { const l = moisPossibles(aujourdhui); return b.depart !== null && l.includes(b.depart) ? b.depart : l[0] ?? aujourdhui.slice(0, 7); };
/** Mois suivis, du départ au mois en cours, avec les horaires habituels. Un mois sans personne n'est pas créé : il ne serait jamais « à finir ». */
export function dossierOuvert(b: Brouillon, d: Dossier, contexte: Contexte, nouvelId: () => Id): { readonly dossier: Dossier; readonly mois: readonly Mois[] } {
  const enfants = b.enfants.map((e) => creerEnfant(e, nouvelId(), contexte.maintenant)), ctx: Contexte = { ...contexte, enfants }, depart = departDe(b, ctx.aujourdhui);
  const mois = moisPossibles(ctx.aujourdhui).filter((m) => m >= depart).reverse().map((m) => preremplir(moisVide(Number(m.slice(0, 4)), Number(m.slice(5)), ctx.maintenant), ctx)).filter((m) => m.jours.length > 0);
  return { dossier: { ...d, prenom: b.prenom.trim(), nom: b.nom.trim(), employeur: b.employeur.trim(), enfants, mois }, mois };
}
