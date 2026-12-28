<script lang="ts">
  import { Bouton } from "../../ui/composants/index.ts";
  import type { Etat } from "../../ui/etat.svelte.ts";
  const { etat }: { etat: Etat } = $props();
</script>

{#if etat.exemple}<p class="petit doux">Quitter d'abord l'exemple pour reprendre les données de l'ancien outil.</p>
{:else}<div><Bouton icone="recevoir" onclick={() => { etat.fenetre = "module:ancien-outil"; }}>Reprendre l'ancien outil</Bouton></div>{/if}
