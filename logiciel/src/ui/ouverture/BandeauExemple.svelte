<script lang="ts">
  /** Sous l'en-tête de toutes les pages tant que les données sont celles de l'exemple. */
  import { dossierVide } from "../../core/modele.ts";
  import { Bouton, Fenetre, peutQuitter } from "../composants/index.ts";
  import type { Etat } from "../etat.svelte.ts";
  import { changements } from "./changements.ts";
  const { etat }: { etat: Etat } = $props();
  let demande = $state.raw<readonly string[] | null>(null), enCours = $state(false), bande: HTMLElement | undefined = $state();

  // Collé sous l'en-tête, dont la hauteur change avec la taille du texte et la largeur ; une fenêtre basse les laisse défiler tous les deux.
  $effect(() => {
    const el = bande, tete = document.querySelector<HTMLElement>("header"); if (!el || !tete) return;
    const caler = (): void => { el.style.setProperty("top", getComputedStyle(tete).position === "sticky" ? `${tete.offsetHeight}px` : "0"); }, garde = new ResizeObserver(caler);
    garde.observe(tete); window.addEventListener("resize", caler); caler();
    return () => { garde.disconnect(); window.removeEventListener("resize", caler); };
  });

  /** Intact, il se quitte tout de suite. Modifié, il peut contenir de vraies saisies : rien ne permettrait de les retrouver. */
  function demander(): void {
    if (!peutQuitter()) return;
    const l = changements(etat.dossier, etat.photos.length); if (l.length) demande = l; else void quitter();
  }
  async function quitter(): Promise<void> {
    if (enCours) return;
    enCours = true;
    try {
      await etat.terminer();
      for (const p of etat.photos) if (!(await etat.supprimerPhoto(p.annee, p.mois, p.face))) { demande = null; return; }
      demande = null; // `toutEffacer` ne convient pas : il détruirait aussi de vraies données mises de côté avant l'exemple
      if (await etat.remplacer({ ...dossierVide(), reglages: etat.dossier.reglages })) etat.aller("accueil");
    } finally { enCours = false; }
  }
</script>

<section class="exemple" aria-label="Exemple" bind:this={bande}>
  <span><b>Exemple :</b> données inventées</span>
  <button type="button" onclick={demander}>Quitter l'exemple</button>
</section>
<Fenetre ouverte={demande !== null} titre="L'exemple a été modifié" onfermer={() => { if (!enCours) demande = null; }}>
  <p>Quitter l'exemple efface aussi ce qui y a été ajouté ou changé :</p>
  <ul>{#each demande ?? [] as l (l)}<li>{l}</li>{/each}</ul>
  <p><b>Ces données ne pourront pas être retrouvées.</b> Si certaines sont vraies, faire une copie d'abord.</p>
  {#snippet pied()}
    <Bouton icone="disquette" disabled={enCours} onclick={() => { demande = null; etat.fenetre = "sauvegarde"; }}>Faire une copie d'abord</Bouton>
    <Bouton disabled={enCours} onclick={() => { demande = null; }}>Annuler</Bouton>
    <Bouton disabled={enCours} onclick={() => { void quitter(); }}>Tout effacer et quitter</Bouton>
  {/snippet}
</Fenetre>

<style>
  ul{ margin: 0; padding-left: 1.2rem; }
  .exemple{ position: sticky; top: 0; z-index: 19; display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 0 1rem; padding: 0 1.2rem; background: var(--plein); color: var(--sur-plein); font-size: var(--t-petit); }
  button{ min-height: 44px; padding: 0 .6rem; border: 0; border-radius: var(--r-petit); background: transparent; color: inherit; font-weight: 700; text-decoration: underline; text-underline-offset: .2em; }
  button:hover{ background: rgb(255 255 255 / .16); }
  button:focus-visible{ outline-color: currentColor; outline-offset: -4px; box-shadow: none; }
  @media (forced-colors: active){ .exemple{ border-block: 1px solid; } }
</style>
