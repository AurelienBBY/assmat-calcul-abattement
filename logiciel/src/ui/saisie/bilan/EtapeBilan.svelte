<script lang="ts">
  import { untrack } from "svelte";
  import type { MoisOuvert } from "../ouvert.svelte.ts";
  import AvantCloture from "./AvantCloture.svelte";
  import Equation from "./Equation.svelte";
  import MoisClos from "./MoisClos.svelte";
  import VersDeclaration from "./VersDeclaration.svelte";

  const { ouvert }: { ouvert: MoisOuvert } = $props();
  let fete = $state(false), suite: HTMLElement | undefined = $state();
  /** Clôture, réouverture ou enregistrement refusé : le bouton pressé a disparu, le clavier et la lecture reprennent au titre qui l'a remplacé. */
  let avant = untrack(() => ouvert.verrou);
  $effect(() => {
    const v = ouvert.verrou;
    if (v === avant) return;
    avant = v;
    if (!v) fete = false;
    const titre = suite?.querySelector("h2");
    if (titre && document.activeElement === document.body) { titre.tabIndex = -1; titre.focus({ preventScroll: true }); }
  });
</script>

<div class="etape">
  <Equation {ouvert} />
  <div class="deux">
    <div bind:this={suite}>
      {#if ouvert.verrou}<MoisClos {ouvert} {fete} />
      {:else}<AvantCloture {ouvert} oncloture={() => { fete = true; }} />{/if}
    </div>
    <VersDeclaration {ouvert} />
  </div>
</div>

<style>
  .etape, .deux { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--e-4); }
  .deux { grid-template-columns: repeat(auto-fit, minmax(min(100%, 24rem), 1fr)); align-items: start; }
</style>
