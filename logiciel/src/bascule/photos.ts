/**
 * Photos des fiches dans l'ancien outil (storage/fiches.js) : clé « AAAA-MM:recto », contenu « data:image/jpeg;base64,… ».
 * L'image elle-même est contrôlée ensuite par l'écran, qui sait l'ouvrir.
 */
import type { Face, InfoPhoto, PhotoReprise } from "../stockage/contrat.ts";
import type { Avertissement, Photo } from "./ancien-outil.ts";
import type { PhotoSupprimee } from "./fichiers.ts";

/** Clé d'une photo dans l'ancien outil. */
export const clePhoto = (p: LieuPhoto): string => `${p.annee}-${String(p.mois).padStart(2, "0")}:${p.face}`;
export interface LieuPhoto { readonly annee: number; readonly mois: number; readonly face: Face }
export interface PhotoAncienne extends LieuPhoto { readonly contenu: Uint8Array; readonly modifieLe: string }
export const lieuPhoto = (p: LieuPhoto): string => `Photo ${String(p.mois).padStart(2, "0")}/${p.annee}, ${p.face}`;
const memeLieu = (a: LieuPhoto, b: LieuPhoto): boolean => a.annee === b.annee && a.mois === b.mois && a.face === b.face;
function lieu(annee: number, cle: string): LieuPhoto | null {
  const m = /^(\d{4})-(0[1-9]|1[0-2]):(recto|verso)$/.exec(cle);
  return m && Number(m[1]) === annee ? { annee, mois: Number(m[2]), face: m[3] as Face } : null;
}
const dateDe = (t: unknown, sinon: string): string => (typeof t === "string" && t.length > 0 && t.length <= 64 ? t : sinon);

export function decoderPhotos(photos: readonly Photo[], maintenant: string): { readonly photos: readonly PhotoAncienne[]; readonly avertissements: readonly Avertissement[] } {
  const bonnes: PhotoAncienne[] = [], avertissements: Avertissement[] = [];
  for (const { annee, cle, contenu } of photos) {
    const ici = lieu(annee, cle);
    if (!ici) { avertissements.push({ ou: `Photos ${annee}`, message: `Photo « ${cle.slice(0, 40)} » sans mois reconnu : non reprise.` }); continue; }
    const data = contenu["data"], virgule = typeof data === "string" ? data.indexOf(",") : -1, codee = typeof data === "string" && /^data:[^,]{0,200};base64$/.test(data.slice(0, virgule)) ? data.slice(virgule + 1) : "";
    let octets: Uint8Array | null = null;
    try { octets = codee ? Uint8Array.from(atob(codee), (c) => c.charCodeAt(0)) : null; } catch { /* signalé juste après */ }
    if (!octets) { avertissements.push({ ou: lieuPhoto(ici), message: "Photo illisible dans la copie : non reprise." }); continue; }
    bonnes.push({ ...ici, contenu: octets, modifieLe: dateDe(contenu["updatedAt"], maintenant) });
  }
  return { photos: bonnes.sort((a, b) => a.annee - b.annee || a.mois - b.mois || (a.face < b.face ? -1 : 1)), avertissements };
}

/** À décider. Sans réponse, ce qui est ici reste. `photo` : celle de l'ancien outil ; null s'il l'a supprimée. */
export interface EcartPhoto extends LieuPhoto { readonly type: "photo"; readonly raison: "differente" | "effacee-ici" | "supprimee-la-bas"; readonly photo: PhotoAncienne | null; readonly modifieLe: string }
export interface TriPhotos {
  readonly aAjouter: readonly PhotoAncienne[];
  readonly aDecider: readonly EcartPhoto[];
  /** Mêmes écarts, mais l'année est déclarée ici : rien n'y change, et c'est dit. */
  readonly figees: readonly EcartPhoto[];
  readonly dejaIci: readonly PhotoAncienne[];
  /** La photo d'ici est plus récente : gardée. */
  readonly plusRecentesIci: number;
  /** Même écart qu'à la reprise précédente, où ce qui est ici a été préféré. */
  readonly dejaDecidees: number;
}
export const SANS_PHOTO: TriPhotos = { aAjouter: [], aDecider: [], figees: [], dejaIci: [], plusRecentesIci: 0, dejaDecidees: 0 };

/** Une photo reprise garde sa date d'origine : avec la liste de la reprise précédente, elle dit qui a changé quoi. */
export async function classerPhotos(anciennes: readonly PhotoAncienne[], supprimees: readonly PhotoSupprimee[], ici: readonly InfoPhoto[], vues: readonly PhotoReprise[], declaree: (annee: number) => boolean, lireIci: (p: InfoPhoto) => Promise<Uint8Array | null>): Promise<TriPhotos> {
  const aAjouter: PhotoAncienne[] = [], ecarts: EcartPhoto[] = [], dejaIci: PhotoAncienne[] = []; let plusRecentesIci = 0, dejaDecidees = 0;
  const noter = (l: LieuPhoto, raison: EcartPhoto["raison"], photo: PhotoAncienne | null, modifieLe: string): void => {
    if (vues.some((v) => memeLieu(v, l) && v.etat === "ecartee" && v.modifieLe === modifieLe)) dejaDecidees++;
    else ecarts.push({ type: "photo", annee: l.annee, mois: l.mois, face: l.face, raison, photo, modifieLe });
  };
  for (const p of anciennes) {
    const la = ici.find((x) => memeLieu(x, p)), vue = vues.find((x) => memeLieu(x, p));
    if (!la) { if (vue && vue.etat !== "attendue") noter(p, "effacee-ici", p, p.modifieLe); else aAjouter.push(p); continue; }
    if (la.modifieLe === p.modifieLe) { dejaIci.push(p); continue; }
    const contenu = la.octets === p.contenu.length ? await lireIci(la) : null;
    if (contenu?.every((o, i) => o === p.contenu[i])) dejaIci.push(p);
    else if (la.modifieLe > p.modifieLe) plusRecentesIci++;
    else noter(p, "differente", p, p.modifieLe);
  }
  for (const s of supprimees) {
    const l = lieu(s.annee, s.cle), la = l && ici.find((x) => memeLieu(x, l));
    // Seulement si celle d'ici vient d'avant la suppression.
    if (l && la && la.modifieLe < s.modifieLe) noter(l, "supprimee-la-bas", null, s.modifieLe);
  }
  return { aAjouter, dejaIci, plusRecentesIci, dejaDecidees, aDecider: ecarts.filter((e) => !declaree(e.annee)), figees: ecarts.filter((e) => declaree(e.annee)) };
}

/**
 * Liste à garder avec la reprise. Une photo « attendue » qui n'arrive jamais trahit une reprise interrompue. `disparue` : l'ancien outil ne
 * l'a plus, il n'y a plus rien à attendre.
 */
export function photosVues(avant: readonly PhotoReprise[], t: TriPhotos, choisies: ReadonlySet<unknown>, disparue: (p: LieuPhoto) => boolean = () => false): PhotoReprise[] {
  const l = new Map(avant.filter((v) => !(v.etat === "attendue" && disparue(v))).map((v) => [lieuPhoto(v), v]));
  const poser = (p: LieuPhoto & { readonly modifieLe: string }, etat: PhotoReprise["etat"]): void => { l.set(lieuPhoto(p), { annee: p.annee, mois: p.mois, face: p.face, modifieLe: p.modifieLe, etat }); };
  for (const p of t.aAjouter) poser(p, "attendue");
  for (const p of t.dejaIci) poser(p, "reprise");
  // Suppression choisie : elle n'est pas encore faite. Rien n'est noté, pour qu'elle soit redemandée si le logiciel s'arrête avant.
  for (const e of t.aDecider) if (!choisies.has(e)) poser(e, "ecartee"); else if (e.photo) poser(e, "attendue");
  return [...l.values()];
}
/** Photos annoncées par la dernière reprise et jamais arrivées. */
export const photosManquantes = (vues: readonly PhotoReprise[]): PhotoReprise[] => vues.filter((v) => v.etat === "attendue");
