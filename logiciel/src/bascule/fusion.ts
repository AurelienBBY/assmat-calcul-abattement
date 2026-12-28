/**
 * Nouvelle reprise pendant la période où les deux outils servent. Trois versions sont comparées, par leur contenu et
 * jamais par leurs dates : la dernière reprise (`base`), les données d'ici, et la nouvelle copie de l'ancien outil.
 * Seul ce qui n'a changé QUE dans l'ancien outil est repris d'office ; le reste est rendu à décider.
 */
import { estDeclaree, identique, ModificationRefusee } from "../core/contexte.ts";
import { cleMois, type Dossier, type Enfant, type Mois } from "../core/modele.ts";
import type { Centimes, Id } from "../core/types.ts";

/** `sans-reference` : les deux versions diffèrent et rien ne dit laquelle a changé (pas de `base`). */
export type RaisonMois = "annee-declaree" | "mois-cloture" | "modifie-des-deux-cotes" | "sans-reference" | "absent-de-l-ancien";
type Champ<C extends string, T> = { readonly champ: C; readonly ici: T; readonly ancien: T };
/** Une différence à montrer : valeur d'ici, valeur de l'ancien outil. La garder ne demande rien ; prendre l'ancienne : `prendreAncien`. */
export type Ecart =
  | { readonly type: "mois"; readonly annee: number; readonly mois: number; readonly raison: RaisonMois; readonly ici: Mois | null; readonly ancien: Mois | null }
  | ({ readonly type: "enfant"; readonly enfant: Id } & (Champ<"prenom", string> | Champ<"premierJour" | "dernierJour", Enfant["premierJour"]> | Champ<"horaires", Enfant["horaires"]>))
  | ({ readonly type: "annee"; readonly annee: number } & Champ<"smicImpose", Centimes | null>)
  | ({ readonly type: "identite" } & Champ<"prenom" | "nom" | "employeur", string>);
export interface Fusion {
  /** Données d'ici, avec ce qui pouvait être repris sans risque. */
  readonly dossier: Dossier;
  /** Mois repris d'office (« 2026-03 »). */
  readonly repris: readonly string[];
  readonly aDecider: readonly Ecart[];
}

const cle = (m: Mois): string => cleMois(m.annee, m.mois);
const memeMois = (a: Mois | undefined, b: Mois | undefined): boolean => identique(a && { ...a, modifieLe: "" }, b && { ...b, modifieLe: "" });
const parCle = (l: readonly Mois[]): Map<string, Mois> => new Map(l.map((m) => [cle(m), m]));

/**
 * `repris` vient de `reprendre`, avec `dejaConnus: ici.enfants`. `base` : le dossier rendu par la reprise précédente,
 * à conserver tel quel ; null s'il est perdu : toute différence est alors à décider.
 */
export function fusionner(ici: Dossier, repris: Dossier, base: Dossier | null): Fusion {
  const aDecider: Ecart[] = [], pris: string[] = [], neufs = parCle(repris.mois), avant = parCle(base?.mois ?? []), locaux = parCle(ici.mois), annees = new Set(repris.annees.map((a) => a.annee));
  /** Changé dans l'ancien outil depuis la dernière reprise, et différent d'ici. */
  const differe = (i: unknown, a: unknown, b: unknown): boolean => !identique(i, a) && (base === null || !identique(a, b));

  // --- Mois
  const mois = [...ici.mois];
  for (const k of [...new Set([...neufs.keys(), ...avant.keys()])].sort()) {
    const n = neufs.get(k), b = avant.get(k), i = locaux.get(k), un = n ?? b;
    if (!un || !annees.has(un.annee) || memeMois(i, n) || (base && memeMois(n, b) && (i || !n))) continue; // absent d'ici sans trace de suppression : tout a été remplacé depuis, il revient
    const raison: RaisonMois | null = estDeclaree(ici.annees, un.annee) ? "annee-declaree" : !n ? "absent-de-l-ancien" : !i ? null : i.cloture ? "mois-cloture" : !base ? "sans-reference" : memeMois(i, b) ? null : "modifie-des-deux-cotes";
    if (raison || !n) { if (i || n) aDecider.push({ type: "mois", annee: un.annee, mois: un.mois, raison: raison ?? "absent-de-l-ancien", ici: i ?? null, ancien: n ?? null }); continue; }
    if (i) mois[mois.indexOf(i)] = n; else mois.push(n);
    pris.push(k);
  }

  // --- Enfants, réglages, identité : jamais d'office, car les mois d'ici en dépendent
  for (const n of repris.enfants) {
    const i = ici.enfants.find((e) => e.id === n.id), b = base?.enfants.find((e) => e.id === n.id); if (!i) continue;
    const e = { type: "enfant", enfant: n.id } as const;
    if (differe(i.prenom, n.prenom, b?.prenom)) aDecider.push({ ...e, champ: "prenom", ici: i.prenom, ancien: n.prenom });
    for (const champ of ["premierJour", "dernierJour"] as const) if (differe(i[champ], n[champ], b?.[champ])) aDecider.push({ ...e, champ, ici: i[champ], ancien: n[champ] });
    if (differe(i.horaires, n.horaires, b?.horaires)) aDecider.push({ ...e, champ: "horaires", ici: i.horaires, ancien: n.horaires });
  }
  for (const n of repris.annees) {
    const i = ici.annees.find((a) => a.annee === n.annee); if (!i) continue;
    if (differe(i.smicImpose, n.smicImpose, base?.annees.find((a) => a.annee === n.annee)?.smicImpose)) aDecider.push({ type: "annee", annee: n.annee, champ: "smicImpose", ici: i.smicImpose, ancien: n.smicImpose });
  }
  const sansProfil = !repris.prenom && !repris.nom && !repris.employeur; // copie sans profil : rien à comparer
  for (const champ of ["prenom", "nom", "employeur"] as const) if (!sansProfil && differe(ici[champ], repris[champ], base?.[champ])) aDecider.push({ type: "identite", champ, ici: ici[champ], ancien: repris[champ] });

  // Première reprise dans un logiciel encore vide : elle retrouve ce qu'elle avait. Ensuite, modules, employeur et réglages d'ici ne bougent plus.
  const premiere = base === null && !ici.enfants.length && !ici.mois.length, libre = premiere && ici.ficheEmployeur.type === null && !ici.modules.length;
  const depart = libre ? { ficheEmployeur: repris.ficheEmployeur, modules: repris.modules, reglages: { ...ici.reglages, vueSaisie: repris.reglages.vueSaisie } } : {};
  return { repris: pris, aDecider, dossier: {
    ...ici, ...depart, mois: mois.sort((a, b) => (cle(a) < cle(b) ? -1 : 1)),
    enfants: [...ici.enfants, ...repris.enfants.filter((n) => !ici.enfants.some((e) => e.id === n.id))],
    annees: [...ici.annees, ...repris.annees.filter((n) => !ici.annees.some((a) => a.annee === n.annee))].sort((a, b) => a.annee - b.annee)
  } };
}

/**
 * Prend la valeur de l'ancien outil pour un écart, sur décision de l'utilisatrice, même si le mois est clôturé.
 * Refusé pour une année déclarée : la rouvrir d'abord. Après un changement d'enfant, appeler `reporterEnfant`.
 */
export function prendreAncien(d: Dossier, e: Ecart, maintenant: string): Dossier {
  if ((e.type === "mois" || e.type === "annee") && estDeclaree(d.annees, e.annee)) throw new ModificationRefusee("annee-declaree");
  switch (e.type) {
    case "identite": return { ...d, [e.champ]: e.ancien };
    case "annee": return { ...d, annees: d.annees.map((a) => (a.annee === e.annee ? { ...a, smicImpose: e.ancien, modifieLe: maintenant } : a)) };
    case "enfant": return { ...d, enfants: d.enfants.map((x) => (x.id === e.enfant ? { ...x, [e.champ]: e.ancien, modifieLe: maintenant } : x)) };
    case "mois": {
      const lui = (m: Mois) => m.annee === e.annee && m.mois === e.mois, ancien = e.ancien;
      if (!ancien) return { ...d, mois: d.mois.map((m) => (lui(m) ? { ...m, modifieLe: maintenant, supprimeLe: maintenant } : m)) };
      return { ...d, mois: [...d.mois.filter((m) => !lui(m)), { ...ancien, modifieLe: maintenant }].sort((a, b) => (cle(a) < cle(b) ? -1 : 1)) };
    }
  }
}
