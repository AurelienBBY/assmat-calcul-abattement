<script lang="ts">
  import { tick } from "svelte";
  import { Carte } from "../../composants/index.ts";
  import Place from "../../modules/Place.svelte";
  import type { MoisOuvert } from "../ouvert.svelte.ts";
  import AvantCloture from "./AvantCloture.svelte";
  import Equation from "./Equation.svelte";
  import { garder } from "./garder.ts";
  import MoisClos from "./MoisClos.svelte";
  import VersDeclaration from "./VersDeclaration.svelte";

  const { ouvert }: { ouvert: MoisOuvert } = $props();
  let attente = $state(false), fete = $state(false), suite: HTMLElement | undefined = $state();
  /** Clôture ou réouverture : rien n'est annoncé avant d'être sur l'ordinateur. */
  async function enregistrer(faire: () => boolean, annonce?: string): Promise<void> {
    const { etat } = ouvert;
    fete = false; attente = true;
    const reussi = await garder(ouvert, "cloture", faire);
    attente = false; fete = reussi && !annonce;
    if (reussi && annonce) etat.message = { texte: annonce };
    await tick();
    // Le bouton pressé a disparu : le clavier et la lecture reprennent au titre qui l'a remplacé.
    const titre = suite?.querySelector("h2");
    if (titre && document.activeElement === document.body) { titre.tabIndex = -1; titre.focus({ preventScroll: true }); }
  }
</script>

<div class="etape">
  <Equation {ouvert} />
  <div class="deux">
    <div bind:this={suite}>
      {#if attente}<Carte><p role="status">Enregistrement…</p></Carte>
      {:else if ouvert.verrou}<MoisClos {ouvert} {fete} onenregistrer={(f, annonce) => { void enregistrer(f, annonce); }} />
      {:else}<AvantCloture {ouvert} onenregistrer={(f) => { void enregistrer(f); }} />{/if}
    </div>
    <VersDeclaration {ouvert} />
    <Place etat={ouvert.etat} ou="bilan" avec={{ ouvert }} />
  </div>
</div>

<style>
  .etape, .deux { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--e-4); }
  .deux { grid-template-columns: repeat(auto-fit, minmax(min(100%, 24rem), 1fr)); align-items: start; }
</style>
