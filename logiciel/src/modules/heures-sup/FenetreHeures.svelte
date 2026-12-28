<script lang="ts">
  /** Heures supplémentaires, jour par jour. Elles n'entrent dans aucun montant. */
  import { SEUIL } from "../../core/heures-sup.ts";
  import { Fenetre } from "../../ui/composants/index.ts";
  import { dateLongue, duree, majuscule, moisAnnee, pluriel } from "../../ui/formats.ts";
  import type { MoisOuvert } from "../../ui/saisie/ouvert.svelte.ts";
  import { heuresDe } from "./lecture.ts";

  const { ouvert, ouverte, onfermer }: { ouvert: MoisOuvert; ouverte: boolean; onfermer: () => void } = $props();
</script>

<Fenetre {ouverte} titre={`Heures supplémentaires, ${moisAnnee(ouvert.annee, ouvert.numero)}`} {onfermer}>
  {const h = $derived(heuresDe(ouvert))}
  <p><b class="nombre total">{duree(h.duesMinutes)}</b> pour information. Au-delà de {duree(SEUIL)} dans la journée, toute demi-heure commencée compte. Les réunions s'ajoutent.</p>
  {#if h.jours.length}
    <ul>
      {#each h.jours as j (j.date)}
        <li><span><b>{majuscule(dateLongue(j.date))}</b> <span class="doux">{duree(j.totalMinutes)} {j.totalMinutes > SEUIL ? "de travail" : "de réunion, sans enfant : tout compte"}</span></span><b class="nombre">{duree(j.duesMinutes)}</b></li>
      {/each}
    </ul>
  {:else}<p class="doux">Aucune journée au-delà de {duree(SEUIL)}.</p>{/if}
  {#if h.incomplets.length}<p class="alerte">{pluriel(h.incomplets.length, "journée")} à l'horaire incomplet, pas encore {h.incomplets.length > 1 ? "comptées" : "comptée"}.</p>{/if}
</Fenetre>

<style>
  .total { font-size: 1.5rem; margin-right: .3rem; }
  ul { list-style: none; margin: 0; padding: 0; }
  li { display: flex; justify-content: space-between; gap: var(--e-3); padding: .6rem 0; border-bottom: 1px solid var(--trait); }
  li > span { display: grid; min-width: 0; }
  li > b { white-space: nowrap; }
  .alerte { color: var(--alerte); font-weight: 700; }
</style>
