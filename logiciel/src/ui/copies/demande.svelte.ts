/** Copie ouverte par double-clic. Elle est contrôlée, puis montrée dans la fenêtre « Sauvegarde », qui demande confirmation. */
import type { CopieOuverte } from "../../stockage/copies.ts";
import type { Etat } from "../etat.svelte.ts";
import { phraseErreur } from "./outils.ts";

class Demande {
  controle = $state(false);
  copie = $state.raw<CopieOuverte | null>(null);
  erreur = $state("");
  oublier(): void { this.copie = null; this.erreur = ""; }
}
export const demande = new Demande();

/** À appeler une fois au démarrage. Rend de quoi arrêter. */
export function suivreDemandes(etat: Etat): () => void {
  const copies = etat.copies; if (!copies) return () => undefined;
  const voir = async (annoncer: boolean): Promise<void> => {
    let ouverte = false;
    const montrer = (): void => { if (!ouverte) { ouverte = etat.fenetre !== "sauvegarde"; demande.oublier(); demande.controle = true; etat.fenetre = "sauvegarde"; } };
    // Au démarrage, il n'y a en général pas de fichier : la fenêtre n'apparaît que si le contrôle dure.
    const minuterie = annoncer ? undefined : setTimeout(montrer, 400);
    if (annoncer) montrer();
    try {
      const c = await copies.demandee();
      if (c) { montrer(); demande.copie = c; } else if (ouverte && !demande.copie) etat.fenetre = null;
    } catch (e) { montrer(); demande.erreur = phraseErreur(e); }
    finally { clearTimeout(minuterie); demande.controle = false; }
  };
  const arreter = copies.surDemande(() => { void voir(true); });
  void voir(false);
  return arreter;
}
