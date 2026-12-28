<script lang="ts">
  /** Les photos de l'année, mois par mois. */
  import { Bouton, Carte, Icone } from "../../ui/composants/index.ts";
  import { lignes, reglages } from "../../ui/annees/lecture.ts";
  import type { Etat } from "../../ui/etat.svelte.ts";
  import { majuscule, nomMois, pluriel } from "../../ui/formats.ts";
  import { MoisOuvert } from "../../ui/saisie/ouvert.svelte.ts";
  import { facesManquantes } from "./calcul.ts";
  import FenetreFiche from "./FenetreFiche.svelte";

  const { etat, annee }: { etat: Etat; annee: number } = $props();
  const r = $derived(reglages(etat, annee));
  const fiches = $derived(lignes(etat, annee).map((x) => ({ ...x, manquent: facesManquantes(etat.photos, annee, x.n) })).filter((x) => !x.vide || x.manquent.length < 2));
  const incompletes = $derived(fiches.filter((x) => x.temps === "passe" && x.manquent.length).length);

  // Un mois à part, pour ne pas changer celui qui est ouvert dans la page Saisie ; ses champs suffisent, sans préremplissage.
  // svelte-ignore state_referenced_locally (l'état partagé ne change jamais d'objet)
  const ouvert = new MoisOuvert(etat);
  let fiche = $state(false);
  function voir(n: number): void { ouvert.annee = annee; ouvert.numero = n; fiche = true; }
</script>

<Carte titre="Photos des fiches de présence">
  {#if !fiches.length}<p class="doux">Aucune saisie en {annee}.</p>
  {:else}
    <p class="doux">{incompletes ? `Photos à compléter pour ${pluriel(incompletes, "mois", "mois")}. C'est facultatif.` : "Rien à ajouter pour l'instant."}</p>
    <ul class="fiches">
      {#each fiches as x (x.n)}
        <li>
          <b>{majuscule(nomMois(x.n))}</b>
          {#each ["recto", "verso"] as const as f (f)}
            {const la = $derived(!x.manquent.includes(f))}
            <span class={["face", { la }]}>{#if la}<Icone nom="valide" />{/if}{majuscule(f)}{la ? "" : r.declaree || x.temps === "passe" ? " : pas de photo" : " : à venir"}</span>
          {/each}
          <Bouton aria-haspopup="dialog" aria-label={`${!r.declaree && x.manquent.length ? "Ajouter" : "Voir"} : fiche de présence, ${nomMois(x.n)} ${annee}`} onclick={() => voir(x.n)}>{!r.declaree && x.manquent.length ? "Ajouter" : "Voir"}</Bouton>
        </li>
      {/each}
    </ul>
  {/if}
</Carte>

<FenetreFiche {ouvert} ouverte={fiche} onfermer={() => { fiche = false; }} />

<style>
  .fiches { list-style: none; margin: 0; padding: 0; }
  .fiches li { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1.4fr) minmax(0, 1.4fr) auto; align-items: center; gap: var(--e-1) var(--e-3); padding: .4rem 0; border-top: 1px solid var(--trait); }
  .fiches li > :global(.bouton) { min-width: 6rem; }
  .face { display: inline-flex; align-items: center; gap: .3rem; color: var(--doux); }
  .la { color: var(--ok); font-weight: 700; }
  @media (max-width: 58rem) { .fiches li { grid-template-columns: repeat(2, minmax(0, 1fr)); } .fiches li > :global(.bouton) { grid-area: 1 / 2; justify-self: end; } }
</style>
