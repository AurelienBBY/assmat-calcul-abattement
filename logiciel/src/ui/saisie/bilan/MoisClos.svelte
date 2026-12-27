<script lang="ts">
  /** Mois clôturé : la petite fête, la réouverture. Année déclarée : pourquoi rien ne bouge. */
  import { rouvrir } from "../../../core/mois.ts";
  import { Bouton, Carte, Fenetre, Icone } from "../../composants/index.ts";
  import { majuscule, moisAnnee } from "../../formats.ts";
  import type { MoisOuvert } from "../ouvert.svelte.ts";
  import { bilanDe, smicDouteux } from "./lecture.ts";

  const { ouvert, fete, onenregistrer }: { ouvert: MoisOuvert; fete: boolean; onenregistrer: (faire: () => boolean, annonce: string) => void } = $props();
  const nom = $derived(moisAnnee(ouvert.annee, ouvert.numero)), declaree = $derived(ouvert.verrou === "annee-declaree");
  const ECLATS = ["#ff7a5c", "#ffd45e", "#5aa9ff", "#8bd9b0", "#b79bf5"];
  let demande = $state(false);

  function confirmer(): void {
    demande = false;
    onenregistrer(() => ouvert.changer((m, ctx) => { const r = rouvrir(m, ctx); return r.etat === "rouvert" ? r.mois : m; }), `${majuscule(nom)} est rouvert.`);
  }
</script>

<Carte>
  <div class="clos">
    <span class={["tampon", { fete }]} aria-hidden="true">
      {#if fete}{#each { length: 10 } as _, k (k)}<i style:--a={`${k * 36}deg`} style:background={ECLATS[k % ECLATS.length]}></i>{/each}{/if}
      <span class="rond"><Icone nom="valide" taille="2.2rem" /></span>
    </span>
    <div class="textes">
      <h2>{declaree ? `Année ${ouvert.annee} déclarée` : `${majuscule(nom)} est clôturé`}</h2>
      {#if declaree}<p>Les montants de ce mois ont servi à la déclaration : ils ne changent plus. Pour une correction, rouvrir l'année dans la page Années. La déclaration devra alors être corrigée aussi.</p>
      {:else if bilanDe(ouvert).smicManquant}<p>Tout est enregistré. Il reste à ajouter le SMIC {ouvert.annee} dans les Paramètres : sans lui, l'abattement n'est pas calculé.</p>
      {:else if smicDouteux(ouvert)}<p>Tout est enregistré. Il reste à vérifier le SMIC {ouvert.annee} dans les Paramètres avant la déclaration : l'abattement est provisoire.</p>
      {:else}<p>Tout est enregistré. Rien d'autre à faire pour ce mois.</p>{/if}
    </div>
  </div>
  <div class="rangee">
    {#if declaree}<Bouton onclick={() => ouvert.etat.versAnnee(ouvert.annee)}>Ouvrir la page Années</Bouton>
    {:else}
      <Bouton genre={fete ? "principal" : "simple"} onclick={() => ouvert.etat.aller("accueil")}>Revenir à l'accueil</Bouton>
      <Bouton aria-haspopup="dialog" onclick={() => { demande = true; }}>Rouvrir le mois</Bouton>
    {/if}
  </div>
</Carte>
<Fenetre ouverte={demande} titre={`Rouvrir ${nom} ?`} onfermer={() => { demande = false; }}>
  <p>Le mois redevient modifiable. Il faudra le clôturer de nouveau avant de déclarer l'année.</p>
  {#snippet pied()}
    <Bouton onclick={() => { demande = false; }}>Annuler</Bouton>
    <Bouton genre="principal" onclick={() => { confirmer(); }}>Rouvrir le mois</Bouton>
  {/snippet}
</Fenetre>

<style>
  .clos { display: flex; align-items: center; gap: var(--e-4); }
  .textes { display: grid; gap: var(--e-1); min-width: 0; }
  .tampon { position: relative; flex: none; display: grid; place-content: center; width: 4.4rem; height: 4.4rem; }
  .rond { display: grid; place-content: center; width: 3.8rem; height: 3.8rem; border-radius: 50%; border: 3px solid currentColor; background: var(--ok-fond); color: var(--ok); transform: rotate(-8deg); }
  .fete .rond { animation: tampon .5s var(--rebond) backwards; }
  /* Visibles seulement pendant leur course : sans animation, il n'en reste rien. */
  .tampon i { position: absolute; inset: calc(50% - .3rem) auto auto calc(50% - .3rem); width: .6rem; height: .6rem; border-radius: .15rem; opacity: 0; animation: eclat .9s var(--courbe) .12s; }
  .tampon i:nth-child(even) { border-radius: 50%; }
  @keyframes tampon { from { opacity: 0; transform: rotate(14deg) scale(1.9); } }
  @keyframes eclat { 0% { opacity: 1; transform: rotate(var(--a)) translateY(-1.2rem); } 70% { opacity: 1; } 100% { opacity: 0; transform: rotate(var(--a)) translateY(-3.6rem) scale(.6); } }
</style>
