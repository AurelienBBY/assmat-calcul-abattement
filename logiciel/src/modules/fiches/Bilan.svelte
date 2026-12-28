<script lang="ts">
  /** Rappel, jamais une condition pour clôturer. */
  import { Bouton, Carte } from "../../ui/composants/index.ts";
  import type { MoisOuvert } from "../../ui/saisie/ouvert.svelte.ts";
  import { facesManquantes } from "./calcul.ts";
  import FenetreFiche from "./FenetreFiche.svelte";
  const { ouvert }: { ouvert: MoisOuvert } = $props();
  const faces = $derived(facesManquantes(ouvert.etat.photos, ouvert.annee, ouvert.numero)), verbe = $derived(faces.length && ouvert.verrou !== "annee-declaree" ? "Ajouter" : "Voir");
  let fiche = $state(false);
</script>

<Carte titre="Fiche de présence">
  <div class="ligne" data-module="fiches">
    <p>{!faces.length ? "Photo enregistrée." : verbe === "Voir" ? "Pas de photo complète pour ce mois." : `${faces.length === 2 ? "Photo" : `Photo du ${faces[0]}`} à ajouter. Facultatif.`}</p>
    <Bouton aria-haspopup="dialog" aria-label={`${verbe} : Fiche de présence`} onclick={() => { fiche = true; }}>{verbe}</Bouton>
  </div>
</Carte>
<FenetreFiche {ouvert} ouverte={fiche} onfermer={() => { fiche = false; }} />

<style>.ligne { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--e-2) var(--e-4); }</style>
