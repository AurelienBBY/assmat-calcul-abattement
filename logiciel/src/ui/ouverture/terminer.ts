/** Ce que la première ouverture enregistre, en une seule fois. */
import { moisVide, verrou, vivants, type Contexte } from "../../core/contexte.ts";
import { reporterEnfant } from "../../core/horaires.ts";
import type { Dossier, Enfant, Mois } from "../../core/modele.ts";
import { preremplir } from "../../core/mois.ts";
import type { Id } from "../../core/types.ts";
import type { Identite } from "../../stockage/contrat.ts";
import { commenceEnfant, creerEnfant, fauteEnfant, fautePrenom } from "../parametres/enfant.ts";
import { moisPossibles, type Brouillon } from "./brouillon.ts";

export const departDe = (b: Brouillon, aujourdhui: Contexte["aujourdhui"]): string => { const l = moisPossibles(aujourdhui); return b.depart !== null && l.includes(b.depart) ? b.depart : l[0] ?? aujourdhui.slice(0, 7); };
/** Mois suivis, du départ au mois en cours, avec les horaires habituels. Un mois sans personne n'est pas créé : il ne serait jamais « à finir ». */
export function dossierOuvert(b: Brouillon, d: Dossier, choix: Pick<Dossier, "ficheEmployeur" | "modules" | "reglages">, contexte: Contexte, nouvelId: () => Id): { readonly dossier: Dossier; readonly mois: readonly Mois[] } {
  const enfants = b.enfants.map((e) => creerEnfant(e, nouvelId(), contexte.maintenant)), ctx: Contexte = { ...contexte, ...choix, enfants }, depart = departDe(b, ctx.aujourdhui);
  const mois = moisPossibles(ctx.aujourdhui).filter((m) => m >= depart).reverse().map((m) => preremplir(moisVide(Number(m.slice(0, 4)), Number(m.slice(5)), ctx.maintenant), ctx)).filter((m) => m.jours.length > 0);
  return { dossier: { ...d, ...choix, prenom: b.prenom.trim(), nom: b.nom.trim(), employeur: b.employeur.trim(), enfants, mois }, mois };
}

export interface AReprendre {
  readonly identite: Identite;
  readonly enfants: readonly Enfant[];
  readonly mois: readonly Mois[];
  /** Enfant commencé sans tous ses horaires : à ajouter à la main. */
  readonly inacheve: string | null;
}
/**
 * Brouillon resté en attente alors que des données existent : seulement ce qui manque, rien n'est remplacé.
 * null : il n'apporte rien.
 */
export function aReprendre(b: Brouillon, d: Dossier, contexte: Contexte, nouvelId: () => Id): AReprendre | null {
  const identite: Identite = { prenom: d.prenom || b.prenom.trim(), nom: d.nom || b.nom.trim(), employeur: d.employeur || b.employeur.trim() };
  const connus = vivants(d.enfants).map((e) => e.prenom), c = b.enCours, pret = c && c.rang === null && !fauteEnfant(c.enfant, b.enfants.map((e) => e.prenom));
  const enfants = [...b.enfants, ...(pret ? [c.enfant] : [])].filter((e) => !fautePrenom(e.prenom, connus)).map((e) => creerEnfant(e, nouvelId(), contexte.maintenant));
  const inacheve = c && c.rang === null && !pret && commenceEnfant(c.enfant) ? c.enfant.prenom.trim() || "Un enfant" : null;
  if (!enfants.length && !inacheve && identite.prenom === d.prenom && identite.nom === d.nom && identite.employeur === d.employeur) return null;
  const ctx: Contexte = { ...contexte, enfants: [...contexte.enfants, ...enfants] }, change = new Map<string, Mois>(), cle = (m: Mois): string => `${m.annee}-${m.mois}`, ici = (): Mois[] => vivants(d.mois).map((m) => change.get(cle(m)) ?? m);
  for (const e of enfants) for (const m of reporterEnfant(ici(), ctx, { ...e, horaires: [] })) change.set(cle(m), m);
  const depart = departDe(b, contexte.aujourdhui);
  if (enfants.length) for (const t of moisPossibles(contexte.aujourdhui)) {
    const [annee, mois] = [Number(t.slice(0, 4)), Number(t.slice(5))], m = ici().find((x) => x.annee === annee && x.mois === mois) ?? moisVide(annee, mois, ctx.maintenant);
    if (t < depart || m.jours.length || verrou(m, ctx.annees)) continue;
    const plein = preremplir(m, ctx); if (plein.jours.length) change.set(cle(plein), plein);
  }
  return { identite, enfants, mois: [...change.values()], inacheve };
}
