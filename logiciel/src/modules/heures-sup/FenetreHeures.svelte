<script lang="ts">
  /** Le détail, ligne par ligne. Ces heures n'entrent dans aucun montant. */
  import { ajouterJours } from "../../core/calendrier.ts";
  import { Fenetre } from "../../ui/composants/index.ts";
  import { dateLongue, duree, majuscule, moisAnnee, pluriel } from "../../ui/formats.ts";
  import type { MoisOuvert } from "../../ui/saisie/ouvert.svelte.ts";
  import { semaineCoupee, type Ligne, type Regle } from "./calcul.ts";
  import { heuresDe, regle } from "./lecture.ts";
  import { enPhrases } from "./regles.ts";

  const { ouvert, ouverte, onfermer }: { ouvert: MoisOuvert; ouverte: boolean; onfermer: () => void } = $props();
  const r = $derived(regle(ouvert.etat));
  const quand = (l: Ligne): string => (l.semaine ? `Semaine du ${dateLongue(l.semaine)}` : majuscule(dateLongue(l.date)));
  const quoi = (l: Ligne, x: Regle): string => `${duree(l.totalMinutes)} ${l.reunionSeule ? "de réunion, sans enfant : tout compte" : x.par === "enfant" ? "pour l'enfant le plus présent" : "de travail"}`;
</script>

<Fenetre ouverte={ouverte && r !== null} titre={`Heures supplémentaires, ${moisAnnee(ouvert.annee, ouvert.numero)}`} {onfermer}>
  {#if r}
    {const h = $derived(heuresDe(ouvert, r))} {const coupee = $derived(r.seuilSemaine === null ? null : semaineCoupee(ouvert.etat.dossier.mois, ouvert.annee, ouvert.numero))}
    <p><b class="nombre total">{duree(h.duesMinutes)}</b> pour information. {enPhrases(r, duree)}</p>
    {#if h.lignes.length}
      <ul>
        {#each h.lignes as l (`${l.date}${l.semaine ?? ""}`)}
          <li><span><b>{quand(l)}</b> <span class="doux">{quoi(l, r)}</span></span><b class="nombre">{duree(l.duesMinutes)}</b></li>
        {/each}
      </ul>
    {:else}<p class="doux">Rien au-delà du seuil.</p>{/if}
    {#if coupee}<p class="petit doux">La semaine du {dateLongue(coupee.lundi)} au {dateLongue(ajouterJours(coupee.lundi, 6))} finit le mois suivant{coupee.ici ? ", où rien n'est encore saisi : elle est comptée ici. Elle passera dans le mois suivant dès qu'il sera commencé." : " : elle y est comptée en entier."}</p>{/if}
    {#if h.incomplets.length}<p class="alerte">{pluriel(h.incomplets.length, "journée")} à l'horaire incomplet, pas encore {h.incomplets.length > 1 ? "comptées" : "comptée"}.</p>{/if}
  {/if}
</Fenetre>

<style>
  .total { font-size: 1.5rem; margin-right: .3rem; }
  ul { list-style: none; margin: 0; padding: 0; }
  li { display: flex; justify-content: space-between; gap: var(--e-3); padding: .6rem 0; border-bottom: 1px solid var(--trait); }
  li > span { display: grid; min-width: 0; }
  li > b { white-space: nowrap; }
  .alerte { color: var(--alerte); font-weight: 700; }
</style>
