<script lang="ts">
  import { nomAnnee, nomPhotos, type FichierTrie } from "../../../bascule/fichiers.ts";
  import { BoutonRond, Icone } from "../../composants/index.ts";
  import { pluriel } from "../../formats.ts";
  import { moment } from "../outils.ts";
  import AideCopie from "./AideCopie.svelte";
  import type { RepriseEnCours } from "./reprise.svelte.ts";
  const { r, annee }: { r: RepriseEnCours; annee: number } = $props();
  let entree: HTMLInputElement | undefined = $state(), poser: HTMLButtonElement | undefined = $state();
  let survol = $state(false);

  const contenu = (f: FichierTrie): string => {
    switch (f.genre) {
      case "annee": return `Année ${f.annee} : ${pluriel(f.mois, "mois", "mois")}`;
      case "photos": return `Photos ${f.annee} : ${pluriel(f.photos, "photo")}`;
      case "double": return `Année ${f.annee}, copie plus ancienne : non reprise, une plus récente est choisie`;
      case "refuse": return f.raison;
    }
  };
  function lacher(e: DragEvent): void { e.preventDefault(); survol = false; void r.ajouter([...(e.dataTransfer?.files ?? [])]); }
  function retirer(i: number): void { r.retirer(i); poser?.focus(); }
  const manques = $derived([
    ...r.tri.manquantes.map((a) => `Année ${a} : aucun fichier choisi (${nomAnnee(a)}).`),
    ...r.tri.annees.flatMap((a) => (a.mois === null ? [`Année ${a.annee} : les photos sont là, pas les présences (${nomAnnee(a.annee)}).`] : a.photos === null ? [`Photos ${a.annee} : aucun fichier choisi (${nomPhotos(a.annee)}). S'il n'y a pas de photos, c'est normal.`] : []))
  ]);
</script>

<!-- Lâché à côté, un fichier remplacerait la page du logiciel. -->
<svelte:window ondragover={(e) => e.preventDefault()} ondrop={lacher} />

<p>Choisir tous les fichiers de l'ancien outil en une fois : un par année, et un par année pour les photos. Rien ne change avant la confirmation.</p>
<button bind:this={poser} type="button" data-premier class={["poser", { survol }]} disabled={r.travail !== ""} onclick={() => { if (entree) { entree.value = ""; entree.click(); } }}
  ondragenter={() => { survol = true; }} ondragleave={() => { survol = false; }}>
  <Icone nom="recevoir" taille="1.9rem" /><b>{r.tri.fichiers.length ? "Ajouter des fichiers" : "Choisir les fichiers"}</b><span class="petit">ou les glisser ici</span>
</button>
<input bind:this={entree} type="file" hidden multiple accept=".json,application/json" onchange={(e) => { void r.ajouter([...(e.currentTarget.files ?? [])]); }} />

{#if r.tri.fichiers.length || r.illisibles.length}
  <ul aria-label="Fichiers choisis">
    {#each r.tri.fichiers as f, i (i)}
      <li class={{ refuse: f.genre === "refuse" }}>
        <span class="textes"><b>{contenu(f)}</b><span class="petit doux">{f.nom}{#if f.genre !== "refuse" && f.faitLe}, fait le {moment(f.faitLe)}{/if}</span></span>
        <BoutonRond nom={`Retirer ${f.nom}`} icone="fermer" onclick={() => { retirer(i); }} />
      </li>
    {/each}
    {#each r.illisibles as f, i (i)}<li class="refuse"><span class="textes"><b>{f.raison}</b><span class="petit doux">{f.nom}</span></span></li>{/each}
  </ul>
{/if}
{#if manques.length}
  <div class="manques" role="status"><b>À vérifier</b><ul class="simple">{#each manques as m (m)}<li>{m}</li>{/each}</ul></div>
{/if}
<AideCopie {annee} />

<style>
  .poser { display: grid; place-content: center; justify-items: center; gap: .3rem; min-height: 8rem; padding: 1rem; border: 2px dashed var(--trait-champ); border-radius: var(--r-moyen); background: var(--surface-2); text-align: center; }
  .poser:hover:not(:disabled), .survol { background: var(--survol); border-color: var(--encre); }
  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--e-2); }
  li { display: flex; align-items: center; justify-content: space-between; gap: var(--e-2); padding: .3rem .4rem .3rem .9rem; border-radius: var(--r-moyen); background: var(--surface-2); min-height: 3.2rem; }
  .textes { display: grid; min-width: 0; overflow-wrap: anywhere; }
  .refuse b { color: var(--alerte); }
  .manques { display: grid; gap: .3rem; overflow-wrap: anywhere; }
  .simple { list-style: disc; padding-left: 1.3rem; gap: .2rem; }
  .simple li { display: list-item; padding: 0; background: none; min-height: 0; }
</style>
