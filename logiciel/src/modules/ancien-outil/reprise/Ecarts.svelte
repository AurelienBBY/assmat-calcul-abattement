<script lang="ts">
  import { Bouton, Segment } from "../../../ui/composants/index.ts";
  import type { Etat } from "../../../ui/etat.svelte.ts";
  import { majuscule, moisAnnee } from "../../../ui/formats.ts";
  import { ecrire, type EcartEcrit } from "./ecarts.ts";
  import type { RepriseEnCours } from "./reprise.svelte.ts";
  const { r, etat }: { r: RepriseEnCours; etat: Etat } = $props();
  const PHOTOS = {
    differente: { raison: "Celle de l'ancien outil est plus récente.", ici: "Photo d'ici", ancien: "Photo de l'ancien outil" },
    "effacee-ici": { raison: "Supprimée ici depuis la dernière reprise.", ici: "Aucune photo", ancien: "La photo est toujours là" },
    "supprimee-la-bas": { raison: "Supprimée dans l'ancien outil depuis la dernière reprise.", ici: "La photo est toujours là", ancien: "Aucune photo" }
  } as const;
  const lignes = $derived([
    ...r.ecarts.map((x) => ({ x, t: ecrire(x, etat.dossier) })),
    ...r.photosAChoisir.map((x) => ({ x, t: { titre: `Photo de ${moisAnnee(x.annee, x.mois)}, ${x.face}`, ...PHOTOS[x.raison], fige: false } satisfies EcartEcrit }))
  ]);
  const libres = $derived(lignes.filter((l) => !l.t.fige).length);
</script>

<p>Ces données existent déjà ici et sont différentes dans l'ancien outil. Sans choix, ce qui est ici est gardé.</p>
{#if libres > 1}
  <div class="rangee"><Bouton onclick={() => { r.toutChoisir(false); }}>Tout garder ici</Bouton><Bouton onclick={() => { r.toutChoisir(true); }}>Tout prendre de l'ancien outil</Bouton></div>
{/if}
<ul>
  {#each lignes as { x, t } (x)}
    <li>
      <h3>{majuscule(t.titre)}</h3>
      {#if t.raison}<p class="petit doux">{t.raison}</p>{/if}
      <dl><dt>Ici</dt><dd>{t.ici}</dd><dt>Ancien outil</dt><dd>{t.ancien}</dd></dl>
      {#if !t.fige}
        <Segment legende={t.titre} valeur={r.anciens.has(x) ? "ancien" : "ici"} onchange={(v) => { r.choisir(x, v === "ancien"); }} options={[{ valeur: "ici", texte: "Garder ici" }, { valeur: "ancien", texte: "Prendre l'ancien" }]} />
      {/if}
    </li>
  {/each}
</ul>

<style>
  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--e-3); }
  li { display: grid; grid-template-columns: minmax(0, 1fr); gap: .4rem; padding: .9rem 1rem; border: 1px solid var(--trait); border-radius: var(--r-moyen); }
  dl { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: .15rem .8rem; margin: 0; }
  dt { font-weight: 700; }
  dd { margin: 0; overflow-wrap: anywhere; }
</style>
