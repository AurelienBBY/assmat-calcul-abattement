/** Premier tri des fichiers choisis : ce que chacun contient, ce qui manque, ce qui n'est pas repris. Rien n'est lu en silence. */
import { BORNES } from "../stockage/contrat.ts";
import type { Photo } from "./ancien-outil.ts";

export interface FichierChoisi { readonly nom: string; readonly texte: string }
export type FichierTrie = { readonly nom: string } & (
  | { readonly genre: "annee"; readonly annee: number; readonly mois: number; readonly faitLe: string | null }
  | { readonly genre: "photos"; readonly annee: number; readonly photos: number; readonly faitLe: string | null }
  /** La même année figure dans un fichier plus récent. */
  | { readonly genre: "double"; readonly annee: number; readonly faitLe: string | null }
  | { readonly genre: "refuse"; readonly raison: string }
);
export interface AnneeTrouvee { readonly annee: number; readonly mois: number | null; readonly photos: number | null }
export interface Tri {
  readonly fichiers: readonly FichierTrie[];
  /** À donner à `reprendre`. */
  readonly copies: readonly FichierChoisi[];
  readonly photos: readonly Photo[];
  /** `null` : le fichier n'a pas été choisi. */
  readonly annees: readonly AnneeTrouvee[];
  /** Années sans fichier entre la première et la dernière. */
  readonly manquantes: readonly number[];
}

type Objet = Readonly<Record<string, unknown>>;
const objet = (v: unknown): Objet | null => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Objet) : null);

/** Noms écrits par l'ancien outil, pour dire quel fichier chercher. */
export const nomAnnee = (annee: number): string => `abattement-assmat-${annee}.json`;
export const nomPhotos = (annee: number): string => `abattement-assmat-${annee}-fiches.json`;

export function trier(fichiers: readonly FichierChoisi[]): Tri {
  interface Lu { readonly f: FichierChoisi; readonly trie: FichierTrie; readonly o: Objet }
  const lus = fichiers.map((f): Lu => {
    const refuser = (raison: string): Lu => ({ f, o: {}, trie: { nom: f.nom, genre: "refuse", raison } });
    const debut = f.texte.trimStart().charAt(0);
    let o: Objet | null;
    try { o = objet(JSON.parse(f.texte.replace(/^\uFEFF/, ""))); } catch { return refuser(debut === "{" ? "Fichier incomplet : le copier de nouveau." : "Ce n'est pas une copie de l'ancien outil."); }
    if (!o) return refuser("Ce n'est pas une copie de l'ancien outil.");
    const annee = Number(o["year"]), faitLe = typeof o["exportedAt"] === "string" ? o["exportedAt"] : null;
    if (o["monthIndex"] !== undefined && o["format"] === undefined) return refuser("Copie d'un seul mois : la reprendre d'abord dans l'ancien outil, puis y faire la copie de l'année.");
    if ((o["format"] !== "abmat-year" && o["format"] !== "abmat-fiches") || !Number.isInteger(annee) || annee < BORNES.annee[0] || annee > BORNES.annee[1]) return refuser("Ce n'est pas une copie de l'ancien outil.");
    if (o["format"] === "abmat-year") return Number(o["version"]) > 2 ? refuser("Copie d'une version plus récente, non prise en charge.") : { f, o, trie: { nom: f.nom, genre: "annee", annee, faitLe, mois: Object.keys(objet(o["months"]) ?? {}).length } };
    if (Number(o["version"] ?? 1) > 1) return refuser("Copie d'une version plus récente, non prise en charge.");
    // `data` à null : photo supprimée dans l'ancien outil.
    return { f, o, trie: { nom: f.nom, genre: "photos", annee, faitLe, photos: Object.values(objet(o["photos"]) ?? {}).filter((p) => objet(p)?.["data"] !== null).length } };
  });
  // Même année choisie deux fois (« … (1).json ») : la copie la plus récente est retenue, et l'autre est montrée.
  const retenus = new Map<string, Lu>();
  for (const l of lus) {
    if (l.trie.genre !== "annee" && l.trie.genre !== "photos") continue;
    const cle = `${l.trie.genre} ${l.trie.annee}`, deja = retenus.get(cle);
    if (!deja || (deja.trie.genre === l.trie.genre && (l.trie.faitLe ?? "") > (deja.trie.faitLe ?? ""))) retenus.set(cle, l);
  }
  const gardes = new Set(retenus.values()), annees = new Map<number, AnneeTrouvee>(), copies: FichierChoisi[] = [], photos: Photo[] = [];
  for (const { f, trie, o } of gardes) {
    if (trie.genre !== "annee" && trie.genre !== "photos") continue;
    const la = annees.get(trie.annee) ?? { annee: trie.annee, mois: null, photos: null };
    if (trie.genre === "annee") { copies.push({ nom: f.nom, texte: f.texte.replace(/^\uFEFF/, "") }); annees.set(trie.annee, { ...la, mois: trie.mois }); }
    else { annees.set(trie.annee, { ...la, photos: trie.photos }); for (const [cle, p] of Object.entries(objet(o["photos"]) ?? {})) if (objet(p)?.["data"] !== null) photos.push({ annee: trie.annee, cle, contenu: objet(p) ?? {} }); }
  }
  const liste = [...annees.values()].sort((a, b) => a.annee - b.annee), premiere = liste[0]?.annee ?? 0, derniere = liste.at(-1)?.annee ?? 0;
  return {
    fichiers: lus.map((l) => (gardes.has(l) || l.trie.genre === "refuse" || l.trie.genre === "double" ? l.trie : { nom: l.trie.nom, genre: "double", annee: l.trie.annee, faitLe: l.trie.faitLe })),
    copies, photos, annees: liste,
    manquantes: Array.from({ length: Math.max(0, derniere - premiere) }, (_, n) => premiere + n).filter((a) => !annees.has(a))
  };
}
