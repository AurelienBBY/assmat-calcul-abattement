<script lang="ts">
  import { appliquerPage } from "../src/ui/affichage.ts";
  import { Carte, Message } from "../src/ui/composants/index.ts";
  import FicheJour from "../src/ui/saisie/jour/FicheJour.svelte";
  import type { Etat } from "../src/ui/etat.svelte.ts";
  const { etat }: { etat: Etat } = $props();
  appliquerPage("saisie");
</script>

<h1>Jour par jour</h1>
<div class="large"><Carte>{#if etat.saisie.jour}<FicheJour ouvert={etat.saisie} date={etat.saisie.jour} large />{/if}</Carte></div>
<button type="button">Après la fiche</button>
<Message message={etat.message} onfini={() => { etat.message = null; }} />

<style>
  .large{ max-width: 56rem; }
</style>
