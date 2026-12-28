<script lang="ts">
  /** Tant qu'aucune règle n'est choisie, aucun chiffre : il serait faux. */
  import { Bouton, peutQuitter } from "../../ui/composants/index.ts";
  import { pageModule } from "../../ui/bibliotheque/page.svelte.ts";
</script>

<span>règle à choisir</span> <Bouton genre="discret" aria-haspopup="dialog" aria-label="Choisir la règle des heures supplémentaires" onclick={() => { if (peutQuitter()) pageModule.ouvrir("heures-sup"); }}>Choisir</Bouton>
