/**
 * Vrai pour le second clic d'un double clic. À écarter partout où un bouton laisse sa place à un autre : le second clic
 * retirerait l'absence suivante, remplirait un autre jour ou confirmerait sans avoir lu. Au clavier, `detail` vaut 0.
 */
export const secondClic = (e: MouseEvent): boolean => e.detail > 1;
