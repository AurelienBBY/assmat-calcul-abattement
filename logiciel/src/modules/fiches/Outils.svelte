<script lang="ts">
  import { Bouton, peutQuitter } from "../../ui/composants/index.ts";
  import type { MoisOuvert } from "../../ui/saisie/ouvert.svelte.ts";
  import FenetreFiche from "./FenetreFiche.svelte";
  const { ouvert }: { ouvert: MoisOuvert } = $props();
  let fiche = $state(false);
</script>

<Bouton icone="photo" onclick={() => { if (peutQuitter()) fiche = true; }}>Fiche de présence</Bouton>
<FenetreFiche {ouvert} ouverte={fiche} onfermer={() => { fiche = false; }} />
