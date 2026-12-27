<script lang="ts">
  /** Lot 9. */
  import { Fenetre } from "../composants/index.ts";
  import type { Etat } from "../etat.svelte.ts";
  const { etat, ouverte, onfermer }: { etat: Etat; ouverte: boolean; onfermer: () => void } = $props();
</script>

<Fenetre {ouverte} titre={'Sauvegarde'} {onfermer}><p>Tout est enregistré sur cet ordinateur{etat.vide ? "." : ". La suite arrive bientôt."}</p></Fenetre>
