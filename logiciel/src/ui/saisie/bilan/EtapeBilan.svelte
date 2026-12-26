<script lang="ts">
  import { tick } from "svelte";
  import type { MoisOuvert } from "../ouvert.svelte.ts";
  import AvantCloture from "./AvantCloture.svelte";
  import Equation from "./Equation.svelte";
  import MoisClos from "./MoisClos.svelte";
  import VersDeclaration from "./VersDeclaration.svelte";

  const { ouvert }: { ouvert: MoisOuvert } = $props();
  let fete = $state(false), suite: HTMLElement | undefined = $state();
  /** Le bouton pressé a disparu : le clavier et la lecture reprennent au titre qui l'a remplacé. */
  async function reprendre(cloture: boolean): Promise<void> {
    fete = cloture;
    await tick();
    const titre = suite?.querySelector("h2");
    if (titre) { titre.tabIndex = -1; titre.focus({ preventScroll: true }); }
  }
</script>

<div class="etape">
  <Equation {ouvert} />
  <div class="deux">
    <div bind:this={suite}>
      {#if ouvert.verrou}<MoisClos {ouvert} {fete} onrouvert={() => { void reprendre(false); }} />
      {:else}<AvantCloture {ouvert} oncloture={() => { void reprendre(true); }} />{/if}
    </div>
    <VersDeclaration {ouvert} />
  </div>
</div>

<style>
  .etape, .deux { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--e-4); }
  .deux { grid-template-columns: repeat(auto-fit, minmax(min(100%, 24rem), 1fr)); align-items: start; }
</style>
