/**
 * Ce que la personne déjà équipée lit pour ses impôts : chaque montant, au centime, pour l'exemple et pour des dossiers au hasard.
 * `src` : la version à interroger. Valeurs d'avant les modules : tests/jeux/avant-modules.json, faites sur la version 86f5ae7 de `logiciel`.
 */
import type { Dossier } from "../src/core/modele.ts";
import { hasard } from "./ancien.ts";
import { D, dossierHasard } from "./maquette.ts";
import { regles } from "./sept-jours.ts";

export const CAS: readonly (string | number)[] = ["2026-03-02", "2026-09-14", "2027-01-05", "2027-06-20", ...Array.from({ length: 40 }, (_, i) => i + 1)];
export type Lire = (cas: string | number) => { readonly dossier: Dossier; readonly montants: unknown };
export async function lire(src: string): Promise<Lire> {
  const K = await regles(new URL("core/", src).href), { dossierExemple } = await import(new URL("exemple/exemple.ts", src).href) as typeof import("../src/exemple/exemple.ts");
  return (cas) => {
    const jour = D(typeof cas === "string" ? cas : "2027-02-01"), dossier: Dossier = typeof cas === "string" ? dossierExemple(jour) : dossierHasard(hasard(4000 + cas), 2025 + (cas % 2), { majore: cas % 2 === 0, repas: cas % 3 === 0, oublis: cas % 4 === 0, clos: cas % 5 === 0 ? 9 : 12 });
    const ctx = { ...dossier, aujourdhui: jour, maintenant: "t" }, B = K.bareme(dossier.smicAjoutes), annees = [...new Set(dossier.mois.map((m) => m.annee))].sort();
    return { dossier, montants: annees.map((a) => {
      const b = K.bilanAnnee(dossier.mois, K.reglagesAnnee(dossier.annees, a, ""), ctx, B), d = K.declaration(b);
      return { annee: a, choix: b.choix, manque: K.manqueAuBilan(b), an: [b.recu, b.abattement, b.resteImposable, b.netImposable, b.repas.montant], cases: d && [d.cases, d.papier, d.avec, d.sans, d.provisoire], deux: K.declaration(b, 2)?.cases ?? null, mois: b.mois.map((x) => [x.bilan.mois, x.bilan.recu, x.bilan.abattement, x.bilan.resteImposable, x.etape]) };
    }) };
  };
}
