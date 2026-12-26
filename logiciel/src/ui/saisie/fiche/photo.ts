/** Prépare une photo avant de l'enregistrer : contrôle du fichier, sens (EXIF), taille. Tout se passe sur l'ordinateur. */
import { PHOTO_MAX } from "../../../stockage/contrat.ts";

/** Assez pour relire une fiche écrite à la main, pour environ 500 Ko. */
export const COTE_MAX = 1800;
const QUALITE = 0.85, QUALITE_ROTATION = 0.92;
/** Au-delà, l'ordinateur pourrait manquer de mémoire en ouvrant l'image. */
const FICHIER_MAX = 60 * 1024 * 1024, PIXELS_MAX = 120_000_000;

/** Le message est affichable tel quel. */
export class PhotoRefusee extends Error {}

type Format = "image/jpeg" | "image/png";
const commence = (o: Uint8Array, texte: string, ici = 0): boolean => [...texte].every((c, i) => o[ici + i] === c.charCodeAt(0));
/** D'après le contenu : le nom du fichier peut mentir. */
function formatDe(o: Uint8Array): Format | "heic" | "pdf" | null {
  if (o[0] === 0xff && o[1] === 0xd8 && o[2] === 0xff) return "image/jpeg";
  if (commence(o, "\x89PNG\r\n\x1a\n")) return "image/png";
  if (commence(o, "ftyp", 4) && ["heic", "heix", "hevc", "hevx", "heim", "heis", "mif1", "msf1"].some((m) => commence(o, m, 8))) return "heic";
  return commence(o, "%PDF") ? "pdf" : null;
}
/**
 * Parcourt le fichier de bout en bout. « coupe » : la fin manque, l'image serait grise en bas. « plus » : il contient autre chose que
 * l'image (sens et lieu de la prise de vue, commentaire, vignette…) ; la photo est alors redessinée pour ne garder qu'elle.
 */
type Examen = "net" | "plus" | "coupe";
function examinerJpeg(o: Uint8Array): Examen {
  let i = 2, plus = false, image = false;
  while (i < o.length) {
    const suivant = o.indexOf(0xff, i);
    if (suivant < 0) return "coupe";
    if (suivant > i && !image) plus = true;
    i = suivant + 1;
    const m = o[i] ?? 0xff;
    if (m === 0xff) continue; // remplissage
    i++;
    if (m === 0 || (m >= 0xd0 && m <= 0xd7)) continue; // dans les données de l'image
    if (m === 0xd9) return !image ? "coupe" : plus || i < o.length ? "plus" : "net";
    const taille = ((o[i] ?? 0) << 8) | (o[i + 1] ?? 0);
    if (taille < 2 || i + taille > o.length) return "coupe";
    // Tables, dimensions et début d'image ; en-tête JFIF sans vignette ; profil de couleurs ; Adobe, nécessaire aux couleurs.
    const utile = m === 0xda || m === 0xdb || m === 0xdd || (m >= 0xc0 && m <= 0xcf) || (m === 0xe0 && taille === 16 && commence(o, "JFIF\0", i + 2)) || (m === 0xe2 && commence(o, "ICC_PROFILE\0", i + 2)) || (m === 0xee && taille === 14 && commence(o, "Adobe", i + 2));
    if (!utile) plus = true;
    image = m === 0xda || image;
    i += taille;
  }
  return "coupe";
}
const BLOCS_PNG = ["IHDR", "PLTE", "IDAT", "tRNS", "gAMA", "cHRM", "iCCP", "sRGB", "sBIT", "bKGD", "pHYs"];
function examinerPng(o: Uint8Array): Examen {
  const v = new DataView(o.buffer, o.byteOffset, o.byteLength); let plus = false;
  for (let i = 8; i + 12 <= o.length;) {
    const suite = i + 12 + v.getUint32(i);
    if (suite > o.length) return "coupe";
    if (commence(o, "IEND", i + 4)) return plus || suite < o.length ? "plus" : "net";
    if (!BLOCS_PNG.some((b) => commence(o, b, i + 4))) plus = true;
    i = suite;
  }
  return "coupe";
}

async function ouvrir(o: Uint8Array, type: string, refus: string): Promise<HTMLImageElement> {
  const adresse = URL.createObjectURL(new Blob([o.slice()], { type })), img = new Image();
  try {
    await new Promise<void>((bon, mauvais) => { img.onload = () => bon(); img.onerror = () => mauvais(new PhotoRefusee(refus)); img.src = adresse; });
  } finally { URL.revokeObjectURL(adresse); }
  if (!img.naturalWidth || !img.naturalHeight) throw new PhotoRefusee(refus);
  if (img.naturalWidth * img.naturalHeight > PIXELS_MAX) throw new PhotoRefusee("Cette image est trop grande pour être ouverte.");
  return img;
}
/** Le navigateur applique lui-même le sens noté dans la photo. `quart` : tourne en plus d'un quart de tour à droite. */
async function dessiner(img: HTMLImageElement, type: Format, qualite: number, quart = false): Promise<Uint8Array> {
  const echelle = Math.min(1, COTE_MAX / Math.max(img.naturalWidth, img.naturalHeight)), l = Math.max(1, Math.round(img.naturalWidth * echelle)), h = Math.max(1, Math.round(img.naturalHeight * echelle));
  const toile = document.createElement("canvas"); [toile.width, toile.height] = quart ? [h, l] : [l, h];
  const ctx = toile.getContext("2d");
  if (!ctx) throw new PhotoRefusee("Cette photo n'a pas pu être préparée.");
  if (type === "image/jpeg") { ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, toile.width, toile.height); } // sinon les parties transparentes deviennent noires
  if (quart) { ctx.translate(h, 0); ctx.rotate(Math.PI / 2); }
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, l, h);
  const b = await new Promise<Blob | null>((r) => { toile.toBlob(r, type, qualite); });
  if (!b) throw new PhotoRefusee("Cette photo n'a pas pu être préparée.");
  return new Uint8Array(await b.arrayBuffer());
}

const HEIC = "Cette photo est au format HEIC de l'iPhone, que cet ordinateur ne lit pas. Sur l'iPhone : Réglages, Appareil photo, Formats, « Le plus compatible ». Puis reprendre la photo.";
const ILLISIBLE = "Ce fichier n'est pas une photo lisible. Choisir une photo JPEG ou PNG.";

const COUPEE = "Cette photo est incomplète : la fin du fichier manque. La copier de nouveau, puis recommencer.";

/** Photo choisie → contenu à enregistrer. Une petite photo sans rien d'autre que son image est gardée telle quelle. */
export async function preparer(fichier: Blob): Promise<Uint8Array> {
  if (!fichier.size) throw new PhotoRefusee("Ce fichier est vide. Choisir une photo JPEG ou PNG.");
  if (fichier.size > FICHIER_MAX) throw new PhotoRefusee("Ce fichier est trop lourd. Choisir une photo de moins de 60 Mo.");
  let o: Uint8Array;
  try { o = new Uint8Array(await fichier.arrayBuffer()); } catch { throw new PhotoRefusee("Ce fichier n'a pas pu être lu. Le copier sur l'ordinateur, puis recommencer."); }
  const format = formatDe(o);
  if (format === "pdf") throw new PhotoRefusee("Ce fichier est un PDF. Choisir une photo JPEG ou PNG de la fiche.");
  if (format === null) throw new PhotoRefusee(ILLISIBLE);
  const examen = format === "heic" ? "plus" : format === "image/png" ? examinerPng(o) : examinerJpeg(o);
  if (examen === "coupe") throw new PhotoRefusee(COUPEE);
  const heic = format === "heic", img = await ouvrir(o, heic ? "image/heic" : format, heic ? HEIC : ILLISIBLE);
  const grande = Math.max(img.naturalWidth, img.naturalHeight) > COTE_MAX || o.length > PHOTO_MAX;
  return grande || examen === "plus" ? dessiner(img, "image/jpeg", QUALITE) : o;
}
export const pivoter = async (o: Uint8Array, type: Format): Promise<Uint8Array> => dessiner(await ouvrir(o, type, "Cette photo n'a pas pu être lue."), type, QUALITE_ROTATION, true);
