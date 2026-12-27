/** Premier tri des fichiers choisis : ce que chacun contient, ce qui manque, ce qui n'est pas repris. Rien n'est écarté en silence. */
import { BORNES } from "../stockage/contrat.ts";
import type { Avertissement, Photo } from "./ancien-outil.ts";

export interface FichierChoisi { readonly nom: string; readonly texte: string }
export type FichierTrie = { readonly nom: string } & (
  /** `reuni` : plusieurs fichiers de la même année, réunis comme le fait l'ancien outil. */
  | { readonly genre: "annee"; readonly annee: number; readonly mois: number; readonly faitLe: string | null; readonly reuni: boolean }
  | { readonly genre: "photos"; readonly annee: number; readonly photos: number; readonly faitLe: string | null; readonly reuni: boolean }
  /** Année sans aucune saisie dans l'ancien outil. */
  | { readonly genre: "vide"; readonly annee: number }
  /** Posé par « Préparer le dossier », et pas encore rempli par l'ancien outil. */
  | { readonly genre: "attente"; readonly annee: number; readonly quoi: "annee" | "photos" }
  | { readonly genre: "refuse"; readonly raison: string }
);
export interface AnneeTrouvee { readonly annee: number; /** `null` : le fichier n'a pas été choisi. */ readonly mois: number | null; readonly photos: number | null }
export interface PhotoSupprimee { readonly annee: number; readonly cle: string; readonly modifieLe: string }
export interface Tri {
  readonly fichiers: readonly FichierTrie[];
  /** À donner à `reprendre` : une copie par année. */
  readonly copies: readonly FichierChoisi[];
  readonly photos: readonly Photo[];
  /** Photos supprimées dans l'ancien outil. */
  readonly supprimees: readonly PhotoSupprimee[];
  readonly annees: readonly AnneeTrouvee[];
  /** Années sans fichier entre la première et la dernière. */
  readonly manquantes: readonly number[];
  /** Années de présences dont les photos n'ont pas été données : il faut demander s'il y en a. */
  readonly sansPhotos: readonly number[];
  /** Versions laissées de côté, à redire avant de confirmer. */
  readonly ecartes: readonly Avertissement[];
}

type Objet = Readonly<Record<string, unknown>>;
const objet = (v: unknown): Objet | null => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Objet) : null);
const texte = (v: unknown): string => (typeof v === "string" ? v : "");
const date = (o: Objet | null): string => texte(o?.["updatedAt"]);

/** Noms écrits par l'ancien outil, pour dire quel fichier chercher. */
export const nomAnnee = (annee: number): string => `abattement-assmat-${annee}.json`;
export const nomPhotos = (annee: number): string => `abattement-assmat-${annee}-fiches.json`;

const jour = (iso: string): string => (/^\d{4}-\d\d-\d\d/.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "une date inconnue");
const sansDate = (o: Objet | null): string => JSON.stringify({ ...o, updatedAt: null });

/** La version la plus récente de chaque élément gagne, comme quand l'ancien outil réunit deux appareils. `dire` : l'autre était différente. */
function reunir(l: readonly Objet[], dire: (cle: string, gardee: Objet, autre: Objet) => void): Objet {
  const r = new Map<string, unknown>();
  for (const o of l) for (const [k, v] of Object.entries(o)) {
    const la = objet(r.get(k)), n = objet(v);
    if (!r.has(k) || !la || !n) { if (!r.has(k) || n) r.set(k, v); continue; }
    const neuve = date(n) > date(la);
    if (sansDate(la) !== sansDate(n)) dire(k, neuve ? n : la, neuve ? la : n);
    if (neuve) r.set(k, n);
  }
  return Object.fromEntries(r);
}
const plusRecent = (l: readonly (Objet | null)[]): Objet | null => l.reduce((a, b) => (b && (!a || date(b) > date(a)) ? b : a), null);

interface Lu { readonly o: Objet; readonly trie: FichierTrie }
function lire({ nom, texte: brut }: FichierChoisi): Lu {
  const refuser = (raison: string): Lu => ({ o: {}, trie: { nom, genre: "refuse", raison } });
  let o: Objet | null;
  try { o = objet(JSON.parse(brut.replace(/^\uFEFF/, ""))); } catch { return refuser(brut.trimStart().startsWith("{") ? "Fichier incomplet : le copier de nouveau." : "Ce n'est pas une copie de l'ancien outil."); }
  if (!o) return refuser("Ce n'est pas une copie de l'ancien outil.");
  const annee = Number(o["year"]), faitLe = texte(o["exportedAt"]) || null, deAnnee = o["format"] === "abmat-year";
  if (o["monthIndex"] !== undefined && o["format"] === undefined) return refuser("Copie d'un seul mois : la reprendre d'abord dans l'ancien outil, puis y faire la copie de l'année.");
  if ((!deAnnee && o["format"] !== "abmat-fiches") || !Number.isInteger(annee) || annee < BORNES.annee[0] || annee > BORNES.annee[1]) return refuser("Ce n'est pas une copie de l'ancien outil.");
  if (Number(o["version"] ?? 1) > (deAnnee ? 2 : 1)) return refuser("Copie d'une version plus récente, non prise en charge.");
  if (o["demande"] === true) return { o, trie: { nom, genre: "attente", annee, quoi: deAnnee ? "annee" : "photos" } };
  if (!deAnnee) return { o, trie: { nom, genre: "photos", annee, faitLe, reuni: false, photos: Object.values(objet(o["photos"]) ?? {}).filter((p) => objet(p)?.["data"] !== null).length } };
  const mois = Object.keys(objet(o["months"]) ?? {}).length;
  return { o, trie: mois || o["settings"] ? { nom, genre: "annee", annee, faitLe, reuni: false, mois } : { nom, genre: "vide", annee } };
}

export function trier(fichiers: readonly FichierChoisi[]): Tri {
  const lus = fichiers.map(lire), ecartes: Avertissement[] = [], copies: FichierChoisi[] = [], photos: Photo[] = [], supprimees: PhotoSupprimee[] = [], annees = new Map<number, AnneeTrouvee>();
  const deux = (ou: string, quoi: string, gardee: Objet, autre: Objet): void => { ecartes.push({ ou, message: `Deux versions ${quoi} dans les fichiers : celle du ${jour(date(gardee))} est reprise, celle du ${jour(date(autre))} ne l'est pas.` }); };
  // Le plus récent en premier : à dates égales, c'est lui qui gagne.
  const du = (genre: "annee" | "photos" | "vide", annee: number): Lu[] => lus.filter((l) => l.trie.genre === genre && l.trie.annee === annee).sort((a, b) => texte(b.o["exportedAt"]).localeCompare(texte(a.o["exportedAt"])));
  const nombres = [...new Set(lus.flatMap((l) => (l.trie.genre === "refuse" || l.trie.genre === "attente" ? [] : [l.trie.annee])))].sort((a, b) => a - b), rien = !lus.some((l) => l.trie.genre === "annee");
  for (const annee of nombres) {
    // Un profil peut n'être que dans une copie vide.
    const deAnnee = [...du("annee", annee), ...(rien ? du("vide", annee) : [])], dePhotos = du("photos", annee), premier = deAnnee[0];
    let nombre: number | null = null, images: number | null = null;
    if (premier && deAnnee.length === 1) { const f = fichiers[lus.indexOf(premier)]; if (f) copies.push({ nom: f.nom, texte: f.texte.replace(/^\uFEFF/, "") }); nombre = Object.keys(objet(premier.o["months"]) ?? {}).length; }
    else if (premier) {
      for (const { o, trie } of deAnnee) { const n = Object.keys(objet(o["months"]) ?? {}).length; if (typeof o["monthsCount"] === "number" && o["monthsCount"] !== n) ecartes.push({ ou: trie.nom, message: `Le fichier annonce ${o["monthsCount"]} mois et en contient ${n}.` }); }
      const months = reunir(deAnnee.map((l) => objet(l.o["months"]) ?? {}), (k, g, a) => { deux(`${String(Number(k) + 1).padStart(2, "0")}/${annee}`, "de ce mois", g, a); });
      const reunie = { ...premier.o, months, profile: plusRecent(deAnnee.map((l) => objet(l.o["profile"]))), settings: plusRecent(deAnnee.map((l) => objet(l.o["settings"]))), monthsCount: Object.keys(months).length };
      copies.push({ nom: nomAnnee(annee), texte: JSON.stringify(reunie) }); nombre = reunie.monthsCount;
    }
    if (dePhotos.length) {
      images = 0;
      const reunies = reunir(dePhotos.map((l) => objet(l.o["photos"]) ?? {}), (k, g, a) => { deux(`Photo ${k.slice(5, 7)}/${annee}, ${k.slice(8)}`, "de cette photo", g, a); });
      for (const [cle, p] of Object.entries(reunies)) {
        const x = objet(p);
        if (x?.["data"] === null) supprimees.push({ annee, cle, modifieLe: date(x) }); else { images++; photos.push({ annee, cle, contenu: x ?? {} }); }
      }
    }
    if (nombre !== null || images !== null) annees.set(annee, { annee, mois: nombre, photos: images });
  }
  const liste = [...annees.values()], premiere = liste[0]?.annee ?? 0, derniere = liste.at(-1)?.annee ?? 0;
  // L'ancien outil a relu le dossier préparé : une année dont il n'a pas rempli le fichier de photos n'en a pas.
  const attentes = lus.filter((l) => l.trie.genre === "attente" && l.trie.quoi === "photos"), relu = (depuis: string): boolean => lus.some((l) => l.trie.genre === "photos" && texte(l.o["exportedAt"]) > depuis);
  const sures = new Set(attentes.flatMap((l) => (l.trie.genre === "attente" && relu(texte(l.o["demandeLe"])) ? [l.trie.annee] : [])));
  const plusieurs = (t: FichierTrie): boolean => (t.genre === "annee" || t.genre === "photos") && lus.filter((l) => l.trie.genre === t.genre && l.trie.annee === t.annee).length > 1;
  return {
    fichiers: lus.map(({ trie: t }) => (t.genre === "annee" || t.genre === "photos" ? { ...t, reuni: plusieurs(t) } : t)),
    copies, photos, supprimees, annees: liste,
    manquantes: Array.from({ length: Math.max(0, derniere - premiere) }, (_, n) => premiere + n).filter((a) => !annees.has(a) && !nombres.includes(a)),
    sansPhotos: liste.filter((a) => a.mois && a.photos === null && !sures.has(a.annee)).map((a) => a.annee),
    ecartes: [...ecartes, ...lus.flatMap(({ trie: t }) => (t.genre === "refuse" ? [{ ou: t.nom, message: `Fichier non repris. ${t.raison}` }] : []))]
  };
}
