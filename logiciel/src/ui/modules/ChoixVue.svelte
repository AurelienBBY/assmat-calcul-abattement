<script lang="ts">
  /** Rien à choisir quand le tableau est la seule vue. */
  import LienModule from "../bibliotheque/LienModule.svelte";
  import { Segment } from "../composants/index.ts";
  import type { Etat } from "../etat.svelte.ts";
  const { etat, legende, legendeVisible = false, onchange }: { etat: Etat; legende: string; legendeVisible?: boolean; onchange: (vue: string) => void } = $props();
  const vues = $derived(etat.modules.vues);
</script>

{#if vues.length}<div><Segment {legende} {legendeVisible} valeur={etat.modules.vue?.id ?? "tableau"} {onchange} options={[{ valeur: "tableau", texte: "Tableau" }, ...vues.map((v) => ({ valeur: v.id, texte: v.texte }))]} />{#if etat.modules.vue}<LienModule id={etat.modules.vue.id} nom={etat.modules.vue.texte} />{/if}</div>{/if}

<style>div{ display: flex; flex-wrap: wrap; align-items: end; gap: .2rem; min-width: 0; }</style>
