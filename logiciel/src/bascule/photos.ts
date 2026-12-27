/**
 * Photos des fiches dans l'ancien outil (storage/fiches.js) : clé « AAAA-MM:recto », contenu « data:image/jpeg;base64,… ».
 * L'image elle-même est contrôlée ensuite par l'écran, qui sait l'ouvrir.
 */
import type { Face, InfoPhoto } from "../stockage/contrat.ts";
import type { Avertissement, Photo } from "./ancien-outil.ts";

export interface PhotoAncienne { readonly annee: number; readonly mois: number; readonly face: Face; readonly contenu: Uint8Array; readonly modifieLe: string }
export const lieuPhoto = (p: { readonly annee: number; readonly mois: number; readonly face: Face }): string => `Photo ${String(p.mois).padStart(2, "0")}/${p.annee}, ${p.face}`;

export function decoderPhotos(photos: readonly Photo[], maintenant: string): { readonly photos: readonly PhotoAncienne[]; readonly avertissements: readonly Avertissement[] } {
  const bonnes: PhotoAncienne[] = [], avertissements: Avertissement[] = [];
  for (const { annee, cle, contenu } of photos) {
    const m = /^(\d{4})-(0[1-9]|1[0-2]):(recto|verso)$/.exec(cle);
    if (!m || Number(m[1]) !== annee) { avertissements.push({ ou: `Photos ${annee}`, message: `Photo « ${cle.slice(0, 40)} » sans mois reconnu : non reprise.` }); continue; }
    const ici = { annee, mois: Number(m[2]), face: m[3] as Face }, data = contenu["data"], date = contenu["updatedAt"];
    const virgule = typeof data === "string" ? data.indexOf(",") : -1, codee = typeof data === "string" && /^data:[^,]{0,200};base64$/.test(data.slice(0, virgule)) ? data.slice(virgule + 1) : "";
    let octets: Uint8Array | null = null;
    try { octets = codee ? Uint8Array.from(atob(codee), (c) => c.charCodeAt(0)) : null; } catch { /* signalé juste après */ }
    if (!octets) { avertissements.push({ ou: lieuPhoto(ici), message: "Photo illisible dans la copie : non reprise." }); continue; }
    bonnes.push({ ...ici, contenu: octets, modifieLe: typeof date === "string" && date.length > 0 && date.length <= 64 ? date : maintenant });
  }
  return { photos: bonnes.sort((a, b) => a.annee - b.annee || a.mois - b.mois || (a.face < b.face ? -1 : 1)), avertissements };
}

export interface TriPhotos {
  readonly aAjouter: readonly PhotoAncienne[];
  /** Une autre photo est déjà ici, et celle de l'ancien outil est plus récente : à décider. */
  readonly differentes: readonly PhotoAncienne[];
  readonly dejaIci: number;
  /** La photo d'ici est plus récente : gardée. */
  readonly plusRecentesIci: number;
}
/** Une photo reprise garde sa date d'origine : c'est elle qui dit si elle a changé depuis, d'un côté ou de l'autre. */
export async function classerPhotos(anciennes: readonly PhotoAncienne[], ici: readonly InfoPhoto[], lire: (p: InfoPhoto) => Promise<Uint8Array | null>): Promise<TriPhotos> {
  const aAjouter: PhotoAncienne[] = [], differentes: PhotoAncienne[] = []; let dejaIci = 0, plusRecentesIci = 0;
  for (const p of anciennes) {
    const la = ici.find((x) => x.annee === p.annee && x.mois === p.mois && x.face === p.face);
    if (!la) { aAjouter.push(p); continue; }
    if (la.modifieLe === p.modifieLe) { dejaIci++; continue; }
    const contenu = la.octets === p.contenu.length ? await lire(la) : null;
    if (contenu?.every((o, i) => o === p.contenu[i])) dejaIci++;
    else if (la.modifieLe > p.modifieLe) plusRecentesIci++;
    else differentes.push(p);
  }
  return { aAjouter, differentes, dejaIci, plusRecentesIci };
}
