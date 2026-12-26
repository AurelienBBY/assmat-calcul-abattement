/**
 * Messages affichés et fenêtres ouvertes. Une fenêtre rend inerte tout ce qui est derrière elle : le message doit donc
 * s'afficher dans la fenêtre du dessus. Chaque fenêtre et le composant Message ont leur ZoneMessages, une seule parle.
 */
export interface MessageBref {
  readonly texte: string;
  /** « erreur » : lue tout de suite, reste jusqu'à ce qu'on la ferme. */
  readonly genre?: "info" | "erreur";
  /** Exemple : { texte: "Annuler", faire } */
  readonly action?: { readonly texte: string; readonly faire: () => void };
}

class Tableau {
  info = $state.raw<MessageBref | null>(null);
  erreur = $state.raw<MessageBref | null>(null);
  /** Souris ou clavier sur le message : il ne disparaît pas. */
  retenu = $state(false);
  fenetres = $state.raw<readonly string[]>([]);
  /** Fixé par le composant Message. */
  onfini: (m: MessageBref) => void = () => {};

  poser(m: MessageBref | null): void {
    if (m?.genre === "erreur") this.erreur = m; else this.info = m;
  }
  fermer(m: MessageBref): void {
    if (this.erreur === m) this.erreur = null;
    if (this.info === m) this.info = null;
    this.retenu = false;
    this.onfini(m);
  }
  ouvrirFenetre(id: string): () => void {
    this.fenetres = [...this.fenetres, id];
    return () => { this.fenetres = this.fenetres.filter((x) => x !== id); };
  }
}
export const tableau = new Tableau();
