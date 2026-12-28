<script lang="ts">
  import { tick, untrack, type Snippet } from "svelte";
  import BarreFenetre from "./BarreFenetre.svelte";
  import BoutonRond from "./BoutonRond.svelte";
  import Icone from "./Icone.svelte";
  import { tableau } from "./messages.svelte.ts";
  import { peutQuitter } from "./quitter.ts";
  import ZoneMessages from "./ZoneMessages.svelte";

  /**
   * Règle : une fenêtre qui a un bouton « Enregistrer » travaille sur un brouillon local, copié à l'ouverture. Seul « Enregistrer »
   * écrit ; « Annuler », la croix, Échap et le fond abandonnent le brouillon. Sans ce bouton, chaque choix s'applique tout de suite.
   * Un champ incompris retient la croix, Échap, le fond et « Retour » ; « Annuler » ferme toujours.
   * Le foyer va sur l'élément marqué `data-premier`, sinon sur la fenêtre elle-même, et revient d'où il venait à la fermeture.
   * Entrée dans un champ déclenche le premier bouton principal. Aucun bouton principal n'agit tant qu'un champ est incompris.
   */
  interface Props {
    ouverte: boolean;
    titre: string;
    large?: boolean;
    onfermer: () => void;
    /** Affiche « Retour » (fenêtre en plusieurs étapes). */
    onretour?: (() => void) | undefined;
    children: Snippet;
    pied?: Snippet | undefined;
  }
  let { ouverte, titre, large = false, onfermer, onretour, children, pied }: Props = $props();
  const id = $props.id();
  let boite: HTMLDialogElement | undefined = $state();

  const fermer = (): void => { if (boite && peutQuitter(boite)) onfermer(); };

  $effect(() => {
    const d = boite;
    if (!ouverte || !d) return;
    const avant = document.activeElement;
    d.showModal();
    const retirer = untrack(() => tableau.ouvrirFenetre(id));
    (d.querySelector<HTMLElement>("[data-premier]") ?? d).focus({ preventScroll: true });
    // Changement d'étape : si le bouton pressé a disparu, le clavier reste dans la fenêtre.
    const garde = new MutationObserver(() => { if (document.activeElement === document.body) d.focus({ preventScroll: true }); });
    garde.observe(d, { childList: true, subtree: true });
    return () => {
      garde.disconnect();
      untrack(retirer);
      d.close();
      if (avant instanceof HTMLElement && avant.isConnected) avant.focus({ preventScroll: true });
    };
  });

  const VISABLES = "button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), summary, a[href], [tabindex]";
  async function clavier(e: KeyboardEvent): Promise<void> {
    if (!boite || e.defaultPrevented || (e.target instanceof Element && e.target.closest("dialog") !== boite)) return;
    if (e.key === "Escape") { e.preventDefault(); fermer(); return; }
    if (e.key === "Tab") {
      // Un groupe de boutons radio ne compte que pour un arrêt : celui qui est choisi.
      const l = [...boite.querySelectorAll<HTMLElement>(VISABLES)].filter((x) => x.tabIndex >= 0 && x.getClientRects().length > 0 && !(x instanceof HTMLInputElement && x.type === "radio" && !x.checked));
      const premier = l[0], dernier = l[l.length - 1], ici = document.activeElement;
      if (!premier || !dernier) { e.preventDefault(); return; }
      if (e.shiftKey && (ici === premier || ici === boite)) { e.preventDefault(); dernier.focus(); }
      else if (!e.shiftKey && ici === dernier) { e.preventDefault(); premier.focus(); }
      return;
    }
    const champ = e.target;
    if (e.key === "Enter" && champ instanceof HTMLInputElement && !["button", "checkbox", "radio", "file"].includes(champ.type)) {
      const b = boite.querySelector<HTMLButtonElement>('[data-genre="principal"]:not(:disabled)');
      if (!b) return;
      e.preventDefault();
      b.focus(); // le champ quitté enregistre d'abord sa valeur
      await tick();
      if (b.isConnected && !b.disabled) b.click();
    }
  }
  /** Un montant ou une heure incompris retient la fenêtre : valider ferait perdre ce qui a été tapé. */
  function retenir(e: MouseEvent): void {
    if (!(e.target instanceof Element) || !e.target.closest('[data-genre="principal"]')) return;
    if (!boite || peutQuitter(boite)) return;
    e.preventDefault();
    e.stopPropagation();
  }
  /** Fermer seulement si le clic a commencé ET fini sur le fond : sélectionner du texte ne ferme pas, ni le second clic d'un double clic qui vient d'ouvrir. */
  let fond = false;
  const surFond = (e: MouseEvent): boolean => {
    if (e.target !== boite || !boite) return false;
    const r = boite.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions, a11y_click_events_have_key_events (le clavier passe par Échap et « Fermer ») -->
<dialog bind:this={boite} class={{ large }} aria-labelledby={id} tabindex="-1" onkeydown={clavier} onclickcapture={retenir}
  oncancel={(e) => { if (e.target === boite) { e.preventDefault(); fermer(); } }}
  onclose={(e) => { if (e.target === boite && ouverte && !boite.open) onfermer(); }}
  onpointerdown={(e) => { fond = surFond(e); }} onclick={(e) => { if (fond && e.detail < 2 && surFond(e)) fermer(); fond = false; }}>
  {#if ouverte}
    <div class="tete">
      {#if onretour}<button type="button" class="retour" onclick={() => { if (boite && peutQuitter(boite)) onretour(); }}><Icone nom="precedent" />Retour</button>{/if}
      <h2 {id}>{titre}</h2>
      <BoutonRond nom="Fermer" icone="fermer" onclick={fermer} />
    </div>
    <div class="corps">{@render children()}</div>
    {#if pied}<div class="pied">{@render pied()}</div>{/if}
    <ZoneMessages fenetre={id} />
    <BarreFenetre sur="dialogue" />
  {/if}
</dialog>

<style>
  dialog{ width: min(34rem, calc(100vw - 2rem)); max-width: none; max-height: calc(100vh - 2.8rem); padding: 0; border: 1px solid transparent; border-radius: 1.2rem; background: var(--surface); color: var(--encre); box-shadow: var(--ombre); overflow-y: auto; overscroll-behavior: contain; }
  /* Les boutons de la fenêtre restent dégagés au-dessus de la boîte. */
  :global([data-cadre]) dialog{ max-height: calc(100vh - 76px); }
  dialog.large{ width: min(52rem, calc(100vw - 2rem)); }
  dialog:focus{ outline: none; box-shadow: var(--ombre); }
  dialog[open]{ animation: ouvre .24s var(--courbe); }
  /* Couleur écrite en dur : ::backdrop ne reçoit pas les jetons dans les moteurs les plus anciens visés. */
  dialog::backdrop{ background: rgb(16 12 26 / .55); }
  dialog[open]::backdrop{ animation: apparait .2s; }
  .tete{ position: sticky; top: 0; z-index: 2; display: flex; align-items: center; gap: var(--e-2); padding: 1.1rem 1.2rem .5rem; background: var(--surface); }
  h2{ font-size: var(--t-fenetre); margin-right: auto; min-width: 0; }
  .retour{ display: inline-flex; align-items: center; gap: .2rem; min-height: var(--cible); padding: 0 .8rem 0 .4rem; border: 0; border-radius: var(--r-rond); background: var(--surface-2); font-weight: 700; }
  .retour:hover{ background: var(--survol); }
  .corps{ display: grid; grid-template-columns: minmax(0, 1fr); gap: .9rem; padding: .3rem 1.2rem 1.2rem; }
  .pied{ position: sticky; bottom: 0; z-index: 2; display: flex; flex-wrap: wrap; justify-content: flex-end; gap: var(--e-2); padding: .8rem 1.2rem; background: var(--surface); border-top: 1px solid var(--trait); }
  @keyframes ouvre{ from{ opacity: 0; transform: translateY(3%) scale(.97); } }
</style>
