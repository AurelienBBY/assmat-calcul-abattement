<script lang="ts">
  /** Tout effacer : un mot à taper, une copie proposée avant. */
  import { Bouton, ChampTexte, Fenetre } from "../composants/index.ts";
  import type { Etat } from "../etat.svelte.ts";
  import { pluriel } from "../formats.ts";
  import { oublierBrouillon } from "../ouverture/brouillon.ts";
  const { etat, ouverte, onfermer }: { etat: Etat; ouverte: boolean; onfermer: () => void } = $props();
  const MOT = "EFFACER";
  let tape = $state(""), enCours = $state(false);
  $effect.pre(() => { if (ouverte) tape = ""; });
  const pret = $derived(tape.trim().toUpperCase() === MOT);

  async function effacer(): Promise<void> {
    if (!pret || enCours) return;
    enCours = true;
    try {
      if (!(await etat.toutEffacer())) { onfermer(); return; }
      oublierBrouillon(); onfermer();
      etat.ouverturePassee = false; etat.aller("accueil"); etat.message = { texte: "Tout est effacé de cet ordinateur." };
    } finally { enCours = false; }
  }
</script>

{#snippet boutons()}
  <Bouton disabled={enCours} onclick={onfermer}>Annuler</Bouton>
  <Bouton genre="principal" disabled={!pret || enCours} onclick={() => { void effacer(); }}>{enCours ? "Effacement…" : "Tout effacer"}</Bouton>
{/snippet}

<Fenetre {ouverte} titre="Tout effacer ?" onfermer={() => { if (!enCours) onfermer(); }} pied={boutons}>
  <p>Les enfants, les présences, les salaires, les années et {etat.photos.length ? `les ${pluriel(etat.photos.length, "photo")} de fiches` : "les photos de fiches"} seront effacés de cet ordinateur. <b>Ce geste ne s'annule pas.</b></p>
  <p>Les données mises de côté avant une restauration ou une reprise sont effacées aussi. Les copies faites ailleurs, sur une clé USB par exemple, ne sont pas touchées.</p>
  <p>Les documents d'une année déclarée sont à garder au moins 3 ans : faire une copie avant.</p>
  <div><Bouton icone="disquette" disabled={enCours} onclick={() => { onfermer(); etat.fenetre = "sauvegarde"; }}>Faire une copie d'abord</Bouton></div>
  <ChampTexte etiquette={`Pour confirmer, écrire ${MOT}`} valeur={tape} onchange={(v) => { tape = v; }} onfrappe={(v) => { tape = v; }} longueurMax={20} desactive={enCours} />
</Fenetre>
