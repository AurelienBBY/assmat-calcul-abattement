<script lang="ts">
  /** Mois sans aucun jour noté : le préremplir si des enfants étaient attendus, sinon le valider tel quel. */
  import { onMount, tick } from "svelte";
  import { bornesMois } from "../../../core/calendrier.ts";
  import { joursPreremplis } from "../../../core/mois.ts";
  import { Bouton } from "../../composants/index.ts";
  import { moisAnnee, nomMois, pluriel } from "../../formats.ts";
  import type { MoisOuvert } from "../ouvert.svelte.ts";
  import FinPresences from "./FinPresences.svelte";
  const { ouvert }: { ouvert: MoisOuvert } = $props();
  const jours = $derived(joursPreremplis(ouvert.annee, ouvert.numero, ouvert.enfants, ouvert.ctx.absences).length);
  const passe = $derived(bornesMois(ouvert.annee, ouvert.numero).dernier < ouvert.ctx.aujourdhui);

  let zone: HTMLElement | undefined = $state();
  // Le bouton pressé disparaît avec l'écran qu'il change : le clavier reprend à l'endroit utile.
  onMount(() => { void tick().then(() => { if (document.activeElement === document.body) zone?.querySelector<HTMLElement>("button")?.focus({ preventScroll: true }); }); });
  async function preremplir(): Promise<void> {
    ouvert.preremplir(); await tick();
    if (document.activeElement === document.body) document.querySelector<HTMLElement>("table [data-rang][tabindex='0'], .calendrier [tabindex='0'], [data-semaine]")?.focus({ preventScroll: true });
  }
</script>

<div class="vide" bind:this={zone}>
  <h2 class="titre">Rien n'est encore noté en {moisAnnee(ouvert.annee, ouvert.numero)}.</h2>
  {#if ouvert.verrou}<!-- consultation seulement -->
  {:else if jours}
    <p>{passe ? "Préremplir ce mois y note les horaires habituels et les absences enregistrées." : "Le mois peut être prérempli avec les horaires habituels et les absences enregistrées."} Il reste ensuite à corriger ce qui a été différent.</p>
    <Bouton genre="principal" gros onclick={() => { void preremplir(); }}>Préremplir le mois ({pluriel(jours, "jour")})</Bouton>
  {:else}
    <p>Aucun enfant n'est attendu en {nomMois(ouvert.numero)}. Les enfants et leurs horaires habituels s'indiquent dans les Paramètres.</p>
    <FinPresences {ouvert} />
  {/if}
</div>

<style>
  .vide{ display: grid; justify-items: start; gap: .8rem; padding: 1rem 0; }
  .titre{ font-size: var(--t-carte); }
</style>
