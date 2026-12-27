<script lang="ts">
  /** Sous l'en-tête de toutes les pages tant que les données sont celles de l'exemple. */
  import { vivants } from "../../core/contexte.ts";
  import { dossierVide } from "../../core/modele.ts";
  import { Bouton, Fenetre, peutQuitter } from "../composants/index.ts";
  import type { Etat } from "../etat.svelte.ts";
  import { enumerer } from "../parametres/enfant.ts";
  const { etat }: { etat: Etat } = $props();
  let demande = $state(false), enCours = $state(false), bande: HTMLElement | undefined = $state();
  const ajoutes = $derived(vivants(etat.dossier.enfants).filter((e) => !e.id.startsWith("exemple-")).map((e) => e.prenom));

  // Collé sous l'en-tête, dont la hauteur change avec la taille du texte et la largeur ; une fenêtre basse les laisse défiler tous les deux.
  $effect(() => {
    const el = bande, tete = document.querySelector<HTMLElement>("header"); if (!el || !tete) return;
    const caler = (): void => { el.style.setProperty("top", getComputedStyle(tete).position === "sticky" ? `${tete.offsetHeight}px` : "0"); }, garde = new ResizeObserver(caler);
    garde.observe(tete); window.addEventListener("resize", caler); caler();
    return () => { garde.disconnect(); window.removeEventListener("resize", caler); };
  });

  async function quitter(): Promise<void> {
    if (enCours) return;
    enCours = true;
    try {
      await etat.terminer();
      for (const p of etat.photos) if (!(await etat.supprimerPhoto(p.annee, p.mois, p.face))) { demande = false; return; }
      demande = false; // `toutEffacer` ne convient pas : il détruirait aussi de vraies données mises de côté avant l'exemple
      if (await etat.remplacer({ ...dossierVide(), reglages: etat.dossier.reglages })) etat.aller("accueil");
    } finally { enCours = false; }
  }
</script>

<section class="exemple" aria-label="Exemple" bind:this={bande}>
  <span><b>Exemple :</b> données inventées</span>
  <button type="button" aria-haspopup="dialog" onclick={() => { if (peutQuitter()) demande = true; }}>Quitter l'exemple</button>
</section>
<Fenetre ouverte={demande} titre="Quitter l'exemple ?" onfermer={() => { if (!enCours) demande = false; }}>
  <p>L'exemple est effacé, avec tout ce qui y a été changé ou ajouté. La première ouverture revient, avec ce qui y était déjà tapé.</p>
  {#if ajoutes.length}<p><b>{enumerer(ajoutes)}</b> {ajoutes.length > 1 ? "ont été ajoutés" : "a été ajouté"} pendant l'essai : {ajoutes.length > 1 ? "leurs jours seront effacés" : "ses jours seront effacés"} aussi.</p>{/if}
  {#snippet pied()}
    <Bouton disabled={enCours} onclick={() => { demande = false; }}>Rester dans l'exemple</Bouton>
    <Bouton genre="principal" disabled={enCours} onclick={() => { void quitter(); }}>Quitter l'exemple</Bouton>
  {/snippet}
</Fenetre>

<style>
  .exemple{ position: sticky; top: 0; z-index: 19; display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 0 1rem; padding: 0 1.2rem; background: var(--plein); color: var(--sur-plein); font-size: var(--t-petit); }
  button{ min-height: 44px; padding: 0 .6rem; border: 0; border-radius: var(--r-petit); background: transparent; color: inherit; font-weight: 700; text-decoration: underline; text-underline-offset: .2em; }
  button:hover{ background: rgb(255 255 255 / .16); }
  button:focus-visible{ outline-color: currentColor; outline-offset: -4px; box-shadow: none; }
  @media (forced-colors: active){ .exemple{ border-block: 1px solid; } }
</style>
