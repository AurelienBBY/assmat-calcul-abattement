<script lang="ts">
  /** Des données plus anciennes que la première année demandée à l'ancien outil. */
  import type { RepriseEnCours } from "./reprise.svelte.ts";
  const { r, premiere }: { r: RepriseEnCours; premiere: number | null } = $props();
  const oubliee = $derived(r.avant(premiere));
</script>

{#if oubliee !== null}<p>Première année indiquée : {premiere}, mais des données de {oubliee} existent. Choisir {oubliee} comme première année, puis cliquer de nouveau sur « Préparer le dossier ».</p>{/if}

<style>
  p { color: var(--alerte); font-weight: 700; }
</style>
