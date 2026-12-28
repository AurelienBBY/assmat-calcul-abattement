<script lang="ts">
  /** Tant qu'aucune règle n'est choisie, aucun chiffre : il serait faux. */
  import { Bouton, peutQuitter } from "../../ui/composants/index.ts";
  import type { Etat } from "../../ui/etat.svelte.ts";
  const { etat }: { etat: Etat } = $props();
</script>

<span>règle à choisir</span> <Bouton genre="discret" aria-label="Choisir la règle des heures supplémentaires" onclick={() => { if (peutQuitter()) etat.versParametres("modules"); }}>Choisir</Bouton>
