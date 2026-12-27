<script lang="ts">
  import { version } from "../../../package.json";
  import { Bouton } from "../composants/index.ts";
  import type { Etat } from "../etat.svelte.ts";
  import ChoixAffichage from "./ChoixAffichage.svelte";
  import FenetreEffacer from "./FenetreEffacer.svelte";
  const { etat }: { etat: Etat } = $props();
  let effacer = $state(false);
</script>

<div class="deux">
  <section aria-labelledby="titre-affichage"><h3 id="titre-affichage">Affichage</h3><ChoixAffichage {etat} /></section>
  <div class="colonne">
    <section aria-labelledby="titre-copies">
      <h3 id="titre-copies">Sauvegarde et reprise</h3>
      <p>Une copie sur une clé USB protège des pannes et permet de changer d'ordinateur.</p>
      <div class="rangee">
        <Bouton icone="disquette" onclick={() => { etat.fenetre = "sauvegarde"; }}>Faire ou ouvrir une copie</Bouton>
        {#if !etat.exemple}<Bouton icone="recevoir" onclick={() => { etat.fenetre = "reprise"; }}>Reprendre l'ancien outil</Bouton>{/if}
      </div>
      {#if etat.exemple}<p class="petit doux">Quitter d'abord l'exemple pour reprendre les données de l'ancien outil.</p>{/if}
    </section>
    <!-- Emplacement du lot 12 : recherche et installation des mises à jour. -->
    <section aria-labelledby="titre-version"><h3 id="titre-version">Mises à jour</h3><p>Version installée : <b class="nombre">{version}</b></p></section>
    <section aria-labelledby="titre-donnees">
      <h3 id="titre-donnees">Confidentialité</h3>
      <p>Tout ce qui est saisi reste sur cet ordinateur. Rien n'est envoyé sur internet.</p>
      <div><Bouton onclick={() => { effacer = true; }}>Tout effacer…</Bouton></div>
    </section>
  </div>
</div>
<FenetreEffacer {etat} ouverte={effacer} onfermer={() => { effacer = false; }} />

<style>
  .deux{ display: grid; grid-template-columns: repeat(auto-fit, minmax(min(24rem, 100%), 1fr)); gap: 1.4rem 2.2rem; align-items: start; }
  .colonne, section{ display: grid; grid-template-columns: minmax(0, 1fr); gap: 1.4rem; min-width: 0; }
  section{ gap: .6rem; }
</style>
