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
/** Bloc EXIF : il porte le sens de la photo, et parfois le lieu de la prise de vue. La photo est alors redessinée sans lui. */
function aExif(o: Uint8Array): boolean {
  for (let i = 0; i < Math.min(o.length, 65_536) - 6; i++) if (o[i] === 0x45 && commence(o, "Exif\0", i)) return true;
  return false;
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

/** Photo choisie → contenu à enregistrer. Une petite photo sans bloc EXIF est gardée telle quelle. */
export async function preparer(fichier: Blob): Promise<Uint8Array> {
  if (!fichier.size) throw new PhotoRefusee("Ce fichier est vide. Choisir une photo JPEG ou PNG.");
  if (fichier.size > FICHIER_MAX) throw new PhotoRefusee("Ce fichier est trop lourd. Choisir une photo de moins de 60 Mo.");
  let o: Uint8Array;
  try { o = new Uint8Array(await fichier.arrayBuffer()); } catch { throw new PhotoRefusee("Ce fichier n'a pas pu être lu. Le copier sur l'ordinateur, puis recommencer."); }
  const format = formatDe(o);
  if (format === "pdf") throw new PhotoRefusee("Ce fichier est un PDF. Choisir une photo JPEG ou PNG de la fiche.");
  if (format === null) throw new PhotoRefusee(ILLISIBLE);
  const heic = format === "heic", img = await ouvrir(o, heic ? "image/heic" : format, heic ? HEIC : ILLISIBLE);
  const grande = Math.max(img.naturalWidth, img.naturalHeight) > COTE_MAX || o.length > PHOTO_MAX;
  return heic || grande || aExif(o) ? dessiner(img, "image/jpeg", QUALITE) : o;
}
export const pivoter = async (o: Uint8Array, type: Format): Promise<Uint8Array> => dessiner(await ouvrir(o, type, "Cette photo n'a pas pu être lue."), type, QUALITE_ROTATION, true);
