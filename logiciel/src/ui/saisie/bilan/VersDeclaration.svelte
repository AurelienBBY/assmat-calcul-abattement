<script lang="ts">
  /** Avancement de l'année et montant des mois clôturés. */
  import { BarreAnnee, Carte } from "../../composants/index.ts";
  import { montant, pluriel } from "../../formats.ts";
  import type { MoisOuvert } from "../ouvert.svelte.ts";
  import { anneeDe, barreDe } from "./lecture.ts";

  const { ouvert }: { ouvert: MoisOuvert } = $props();
  const a = $derived(anneeDe(ouvert)), n = $derived(a.clotures.length), sur = $derived(ouvert.annee + 1);
  const sure = $derived(n === 12 && !a.smicAVerifier && !a.horairesIncomplets);
</script>

<Carte titre={`Vers la déclaration ${sur}`}>
  <BarreAnnee annee={ouvert.annee} mois={barreDe(ouvert)} ici={ouvert.numero} />
  {#if a.declaree}
    <p>Reste imposable déclaré : <b class="nombre montant">{montant(a.resteImposable)}</b></p>
  {:else}
    {#if n && a.smicManquant}<p>{pluriel(n, "mois", "mois")} sur 12. Le montant provisoire ne peut pas être donné : un SMIC manque.</p>
    {:else if n}<p>{sure ? "Reste imposable de l'année" : "Reste imposable provisoire"} : <b class="nombre montant">{montant(a.resteImposable)}</b> <span class="doux">pour {n === 1 ? "le mois clôturé" : `les ${n} mois clôturés`}{a.smicAVerifier ? ", SMIC à vérifier" : ""}.</span></p>
    {:else}<p>Aucun mois clôturé pour l'instant.</p>{/if}
    <p class="doux">{n === 12 && (a.smicManquant || a.smicAVerifier) ? `Les 12 mois sont clôturés. Avant la déclaration, il reste le SMIC à ${a.smicManquant ? "ajouter" : "vérifier"} dans les Paramètres.` : n === 12 ? "Les 12 mois sont clôturés : l'année peut être préparée pour la déclaration, dans la page Années." : `Rien à déclarer chaque mois : la déclaration se fait une seule fois, au printemps ${sur}, avec le total de l'année.`}</p>
  {/if}
</Carte>

<style>
  .montant { font-size: 1.3rem; white-space: nowrap; }
</style>
