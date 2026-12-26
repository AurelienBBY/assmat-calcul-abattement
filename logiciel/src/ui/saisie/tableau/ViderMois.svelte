<script lang="ts">
  /** Mois prérempli par erreur : tout effacer, après confirmation, avec « Annuler ». */
  import { remplacerJours } from "../../../core/contexte.ts";
  import { Bouton, Fenetre, peutQuitter } from "../../composants/index.ts";
  import { de, majuscule, moisAnnee, pluriel } from "../../formats.ts";
  import type { MoisOuvert } from "../ouvert.svelte.ts";
  import { secondClic } from "./clic.ts";
  const { ouvert }: { ouvert: MoisOuvert } = $props();
  let ouverte = $state(false);
  const nom = $derived(moisAnnee(ouvert.annee, ouvert.numero)), n = $derived(ouvert.mois.jours.length);
  function vider(e: MouseEvent): void {
    if (secondClic(e)) return;
    ouverte = false;
    ouvert.changer((m, ctx) => remplacerJours(m, ctx, new Map(m.jours.map((j) => [j.date, null]))), `${majuscule(nom)} est vidé.`);
  }
</script>

{#if n && !ouvert.verrou}<div><Bouton genre="discret" onclick={() => { if (peutQuitter()) ouverte = true; }}>Vider ce mois…</Bouton></div>{/if}
<Fenetre {ouverte} titre={`Vider le mois ${de(nom)} ?`} onfermer={() => { ouverte = false; }}>
  <p>{n > 1 ? `Les ${pluriel(n, "jour")} notés seront effacés` : "Le jour noté sera effacé"} : présences, absences et réunions, y compris ce qui a été corrigé à la main.</p>
  <p class="doux">Les montants du salaire et la fiche de présence ne changent pas. Les absences posées à l'avance reviendront si le mois est prérempli à nouveau.</p>
  {#snippet pied()}
    <Bouton onclick={() => { ouverte = false; }}>Annuler</Bouton>
    <Bouton genre="principal" onclick={vider}>Vider le mois</Bouton>
  {/snippet}
</Fenetre>
