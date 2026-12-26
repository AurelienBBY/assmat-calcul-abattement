<script lang="ts">
  /** Titre, avec une explication rangée derrière un « ? » quand il y en a une. */
  let { titre, niveau = 2, aide }: { titre: string; niveau?: 2 | 3 | 4; aide?: string | undefined } = $props();
  let ouverte = $state(false);
  const id = $props.id();
</script>

<div class="ligne">
  <svelte:element this={`h${niveau}`}>{titre}</svelte:element>
  {#if aide}<button type="button" aria-label={`Explication : ${titre}`} aria-expanded={ouverte} aria-controls={id} onclick={() => { ouverte = !ouverte; }}><span aria-hidden="true">?</span></button>{/if}
</div>
{#if aide}<p {id} class="petit doux" hidden={!ouverte}>{aide}</p>{/if}

<style>
  .ligne{ display: flex; align-items: center; gap: var(--e-2); }
  /* Le rond est petit, sa zone cliquable fait 44 px. */
  button{ position: relative; flex: none; width: 1.55rem; height: 1.55rem; padding: 0; border: 1px solid var(--trait-champ); border-radius: 50%; background: var(--surface); font-size: var(--t-note); font-weight: 800; line-height: 1; }
  button::after{ content: ""; position: absolute; inset: 50% auto auto 50%; width: 44px; height: 44px; transform: translate(-50%, -50%); }
  button[aria-expanded="true"]{ background: var(--survol); }
</style>
