/** Le vrai logiciel, le 5 janvier 2027, sur l'exemple de la maquette : décembre 2026 est à finir. */
import type { Page } from "playwright";
import type { Creneau, Dossier, Jour } from "../src/core/modele.ts";
import type { Atelier, Options } from "./atelier.ts";
import { repos } from "./atelier.ts";

export interface Fenetre { etat: { dossier: Dossier; saisie: { annee: number; numero: number; etape: string; jour: string | null; ouvrir(a: number, n: number): void }; aller(p: string): void; remplacer(d: Dossier): Promise<boolean>; enregistrer(d: Dossier, f: () => Promise<void>): Promise<boolean> } }

export async function saisie(a: Atelier, o: Options & { vue?: "tableau" | "jour"; mois?: [number, number]; date?: string } = {}): Promise<Page> {
  const p = await a.ouvrir({ reduit: true, ...o, taille: "normale", chemin: `/tests-ui/lot5.html?date=${o.date ?? "2027-01-05"}` });
  await p.evaluate(([vue, taille, mois]) => {
    const e = (window as unknown as Fenetre).etat;
    e.dossier = { ...e.dossier, reglages: { ...e.dossier.reglages, vueSaisie: vue, tailleTexte: taille } };
    e.aller("saisie"); if (mois) e.saisie.ouvrir(mois[0], mois[1]);
  }, [o.vue ?? "tableau", o.taille ?? "normale", o.mois ?? null] as const);
  await p.getByRole("button", { name: "Mois suivant" }).waitFor();
  await repos(p); return p;
}
export const etat = <T>(p: Page, f: (e: Fenetre["etat"]) => T): Promise<T> => p.evaluate(`(${f.toString()})(window.etat)`) as Promise<T>;
export async function jour(p: Page, date: string): Promise<Jour | null> {
  const d = await etat(p, (e) => e.dossier);
  return d.mois.flatMap((m) => m.jours).find((j) => j.date === date) ?? null;
}
/** « Léa 480-1050 | Tom malade » */
export async function resume(p: Page, date: string): Promise<string> {
  const d = await etat(p, (e) => e.dossier), j = await jour(p, date), h = (c: Creneau) => `${c.arrivee ?? "?"}-${c.depart ?? "?"}`;
  if (!j) return "rien"; if (j.sansAccueil) return `sans accueil ${j.sansAccueil}`;
  return [...j.presences.map((x) => { const q = x.qui; return `${q.type === "enfant" ? d.enfants.find((e) => e.id === q.enfant)?.prenom : `(${q.prenom})`} ${x.absent ? x.motif : x.creneaux.map(h).join("+")}`; }), ...j.reunions.map((c) => `réunion ${h(c)}`)].join(" | ");
}
export const foyer = (p: Page) => p.evaluate(() => document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.textContent?.trim() ?? "");
export const message = (p: Page) => p.getByRole("status").filter({ has: p.locator(".message") }).last();
