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
      case "annee": return `Présences ${f.annee} : ${pluriel(f.mois, "mois", "mois")}${f.reuni ? ", à réunir" : ""}`;
      case "photos": return `Photos ${f.annee} : ${pluriel(f.photos, "photo")}${f.reuni ? ", à réunir" : ""}`;
      case "vide": return `Année ${f.annee} : aucune saisie`;
      case "attente": return `${f.quoi === "annee" ? "Présences" : "Photos"} ${f.annee} : pas encore écrites par l'ancien outil`;
      case "refuse": return f.raison;
    }
  };
  function lacher(e: DragEvent): void { e.preventDefault(); survol = false; void r.ajouter([...(e.dataTransfer?.files ?? [])]); }
  function retirer(i: number): void { r.retirer(i); poser?.focus(); }
  const reunies = $derived(r.tri.fichiers.some((f) => (f.genre === "annee" || f.genre === "photos") && f.reuni));
  /** Les refus d'abord : ils demandent quelque chose. */
  const fichiers = $derived(r.tri.fichiers.map((f, rang) => ({ f, rang })).sort((x, y) => Number(y.f.genre === "refuse") - Number(x.f.genre === "refuse")));
  const refus = $derived(r.illisibles.length + r.tri.fichiers.filter((f) => f.genre === "refuse").length);
  const oubliee = $derived(r.avant(r.premiereDemandee));
  const manques = $derived([
    ...(oubliee === null ? [] : [`Première année demandée : ${r.premiereDemandee}, mais des données de ${oubliee} existent. Dans « Où trouver ces fichiers ? », indiquer ${oubliee} et refaire la marche à suivre.`]),
    ...r.tri.manquantes.map((a) => `Année ${a} : aucun fichier choisi (${nomAnnee(a)}).`),
    ...r.tri.annees.flatMap((a) => (a.mois === null ? [`Année ${a.annee} : les photos sont là, pas les présences (${nomAnnee(a.annee)}).`] : r.tri.sansPhotos.includes(a.annee) ? [`Photos ${a.annee} : aucun fichier choisi (${nomPhotos(a.annee)}).`] : [])),
    ...(reunies ? ["Plusieurs fichiers de la même année : ils seront réunis, la version la plus récente de chaque mois et de chaque photo est gardée."] : [])
  ]);
</script>

<!-- Lâché à côté, un fichier remplacerait la page du logiciel. -->
<svelte:window ondragover={(e) => e.preventDefault()} ondrop={lacher} />

{#if r.manquantes}<p class="refus">La dernière reprise s'est arrêtée avant la fin : {pluriel(r.manquantes, "photo manque", "photos manquent")}. Redonner les mêmes fichiers pour {r.manquantes > 1 ? "les" : "l'"} ajouter.</p>{/if}
<p>Choisir tous les fichiers de l'ancien outil en une fois : un par année, et un par année pour les photos. Rien ne change avant la confirmation.</p>
<button bind:this={poser} type="button" data-premier class={["poser", { survol }]} disabled={r.travail !== ""} onclick={() => { if (entree) { entree.value = ""; entree.click(); } }}
  ondragenter={() => { survol = true; }} ondragleave={() => { survol = false; }}>
  <Icone nom="recevoir" taille="1.9rem" /><b>{r.tri.fichiers.length ? "Ajouter des fichiers" : "Choisir les fichiers"}</b><span class="petit">ou les glisser ici</span>
</button>
<input bind:this={entree} type="file" hidden multiple accept=".json,application/json" onchange={(e) => { void r.ajouter([...(e.currentTarget.files ?? [])]); }} />

{#if r.empechement}<p class={{ refus: r.tri.enAttente.length > 0 }} role="status">{r.empechement}</p>{/if}
{#if refus}<p class="refus" role="alert">{pluriel(refus, "fichier non reconnu", "fichiers non reconnus")} : à voir en haut de la liste.</p>{/if}
{#if r.tri.fichiers.length || r.illisibles.length}
  <ul aria-label="Fichiers choisis">
    {#each r.illisibles as f, i (i)}<li class="refuse"><span class="textes"><b>{f.raison}</b><span class="petit doux">{f.nom}</span></span></li>{/each}
    {#each fichiers as { f, rang } (rang)}
      <li class={{ refuse: f.genre === "refuse" }}>
        <span class="textes"><b>{contenu(f)}</b><span class="petit doux">{f.nom}{#if (f.genre === "annee" || f.genre === "photos") && f.faitLe}, fait le {moment(f.faitLe)}{/if}</span></span>
        <BoutonRond nom={`Retirer ${f.nom}`} icone="fermer" onclick={() => { retirer(rang); }} />
      </li>
    {/each}
  </ul>
{/if}
{#if manques.length}
  <div class="manques" role="status"><b>À vérifier</b><ul class="simple">{#each manques as m (m)}<li>{m}</li>{/each}</ul></div>
{/if}
<AideCopie {annee} {r} />

<style>
  .poser { display: grid; place-content: center; justify-items: center; gap: .3rem; min-height: 8rem; padding: 1rem; border: 2px dashed var(--trait-champ); border-radius: var(--r-moyen); background: var(--surface-2); text-align: center; }
  .poser:hover:not(:disabled), .survol { background: var(--survol); border-color: var(--encre); }
  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--e-2); }
  li { display: flex; align-items: center; justify-content: space-between; gap: var(--e-2); padding: .3rem .4rem .3rem .9rem; border-radius: var(--r-moyen); background: var(--surface-2); min-height: 3.2rem; }
  .textes { display: grid; min-width: 0; overflow-wrap: anywhere; }
  .refus { color: var(--alerte); font-weight: 700; }
  .refuse b { color: var(--alerte); }
  .manques { display: grid; gap: .3rem; overflow-wrap: anywhere; }
  .simple { list-style: disc; padding-left: 1.3rem; gap: .2rem; }
  .simple li { display: list-item; padding: 0; background: none; min-height: 0; }
</style>
