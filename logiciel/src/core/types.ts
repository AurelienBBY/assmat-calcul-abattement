/** Types de base. Un montant et une heure ne peuvent pas être confondus : le contrôle se fait avant l'exécution. */
declare const marque: unique symbol;
type Marque<T, N extends string> = T & { readonly [marque]: N };

/** Montant en centimes entiers. */
export type Centimes = Marque<number, "Centimes">;
/** Minutes depuis minuit, de 0 à 1439. */
export type Minutes = Marque<number, "Minutes">;
/** Date « AAAA-MM-JJ ». */
export type DateIso = Marque<string, "DateIso">;
export type Id = Marque<string, "Id">;

export const centimes = (n: number): Centimes => {
  if (!Number.isSafeInteger(n)) throw new RangeError(`Montant en centimes non entier : ${n}`);
  return n as Centimes;
};
/** Euros (nombre à virgule des anciens fichiers) → centimes. */
export const eurosEnCentimes = (euros: number): Centimes => {
  if (!Number.isFinite(euros)) throw new RangeError(`Montant illisible : ${euros}`);
  return centimes(Math.round(euros * 100));
};
export const somme = (l: readonly Centimes[]): Centimes => centimes(l.reduce((t: number, x) => t + x, 0));

export function lireHeure(texte: string): Minutes | null {
  const m = /^(\d{2}):(\d{2})$/.exec(texte.trim());
  if (!m) return null;
  const h = Number(m[1]), min = Number(m[2]);
  return h < 24 && min < 60 ? ((h * 60 + min) as Minutes) : null;
}

export function lireDate(texte: string): DateIso | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texte);
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.toISOString().slice(0, 10) === texte ? (texte as DateIso) : null; // refuse le 31 février
}

/** Montant en euros entiers, comme sur la déclaration d'impôts. */
export type Euros = Marque<number, "Euros">;
/** Arrondi à l'euro le plus proche, 50 centimes vers le haut. */
export const arrondirEuro = (c: Centimes): Euros => Math.floor((c + 50) / 100) as Euros;
