/**
 * Trajet d'un arrêt à l'autre, sans à-coup : position et vitesse de départ sont celles du moment.
 * Un demi-tour en route commence donc par un freinage. Polynôme de degré 5, arrêt doux (vitesse et accélération nulles).
 */
export interface Trajet { readonly de: number; readonly vers: number; readonly vitesse: number; readonly duree: number }

export function point(t: Trajet, temps: number): { x: number; vitesse: number } {
  const T = t.duree, k = Math.min(1, Math.max(0, temps / T)), d = t.vers - t.de, v = t.vitesse * T;
  if (k === 1) return { x: t.vers, vitesse: 0 };
  const a = 10 * d - 6 * v, b = -15 * d + 8 * v, c = 6 * d - 3 * v;
  return {
    x: t.de + v * k + a * k ** 3 + b * k ** 4 + c * k ** 5,
    vitesse: (v + 3 * a * k ** 2 + 4 * b * k ** 3 + 5 * c * k ** 4) / T,
  };
}
