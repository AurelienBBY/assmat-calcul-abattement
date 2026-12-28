<script lang="ts">
  /** Dans les Paramètres, à côté des parties à déplier : même allure, mais ouvre la bibliothèque. */
  import { Icone, peutQuitter } from "../composants/index.ts";
  import type { Etat } from "../etat.svelte.ts";
  const { etat, onouvrir }: { etat: Etat; onouvrir: () => void } = $props();
  const noms = $derived(etat.modules.actifs.map((m) => m.nom));
</script>

<button type="button" onclick={() => { if (peutQuitter()) onouvrir(); }}>
  <Icone nom="suivant" taille="1.3rem" />
  <span class="textes"><span class="titre">Bibliothèque</span><span class="petit doux">{noms.length ? `Activés : ${noms.join(", ")}` : "Ajouter ce qui vous est utile"}</span></span>
</button>

<style>
  button{ display: flex; align-items: center; gap: .55rem; width: 100%; min-height: 5rem; padding: 1rem 1.4rem 1rem 1.15rem; border: 0 solid; border-radius: var(--r-carte); background: var(--surface); text-align: left; }
  button:hover .titre{ text-decoration: underline; text-underline-offset: .2em; }
  .textes{ display: grid; grid-template-columns: minmax(0, 1fr); gap: .1rem; min-width: 0; }
  .titre{ font-family: var(--police-titre); font-weight: 800; font-size: var(--t-carte); letter-spacing: -.02em; line-height: 1.2; }
  @media (forced-colors: active){ button{ border-width: 1px; } }
</style>
