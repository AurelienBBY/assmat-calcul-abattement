/**
 * Clés pour l'écran d'une liste sans identifiants (relais, réunions, horaires) : chaque élément garde la sienne quand on en
 * retire un autre, et une clé ne resert jamais. Une frappe en cours reste ainsi attachée à son élément.
 */
let compteur = 0;
export function suivreCles<T extends object>(): (l: readonly T[]) => readonly number[] {
  let avant: readonly T[] = [], cles: readonly number[] = [];
  return (l) => {
    // Un retrait ou un ajout laisse les autres éléments intacts ; une modification garde les places.
    const memeLongueur = l.length === avant.length, pris = new Set<number>(); // deux lignes vides peuvent être le même objet
    cles = l.map((x, i) => { const k = memeLongueur ? i : avant.findIndex((y, n) => y === x && !pris.has(n)); pris.add(k); return cles[k] ?? ++compteur; });
    avant = l;
    return cles;
  };
}
