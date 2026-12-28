<script lang="ts">
  /** Page d'un module, ouverte de partout par `pageModule.id`. */
  import { tick } from "svelte";
  import type { DateIso } from "../../core/types.ts";
  import { ecransDe } from "../../modules/registre.ts";
  import { Bouton, Fenetre } from "../composants/index.ts";
  import type { Etat } from "../etat.svelte.ts";
  import { dateComplete } from "../formats.ts";
  import Place from "../modules/Place.svelte";
  import Demonstration from "./Demonstration.svelte";
  import { ecranMontre } from "./demonstration.ts";
  import Galerie from "./Galerie.svelte";
  import { basculer, phraseUtilise } from "./gestes.ts";
  import Interrupteur from "./Interrupteur.svelte";
  import { pageModule } from "./page.svelte.ts";
  import Picto from "./Picto.svelte";
  const { etat }: { etat: Etat } = $props();
  const id = $props.id();
  const m = $derived(etat.modules.liste.find((x) => x.id === pageModule.id) ?? null), actif = $derived(m !== null && etat.modules.actif(m.id));
  const p = $derived(m?.presentation), retenu = $derived(m && etat.modules.retenu(m.id)), ecran = $derived(p ? ecranMontre(p.captures) : null);
  let exemple = $state(false);
  async function fermer(): Promise<void> {
    exemple = false; pageModule.id = null; await tick();
    // Éteint depuis son « ? », le module a emporté ce bouton : le clavier repart du titre de la page.
    if (document.activeElement === document.body) document.querySelector<HTMLElement>("main h1, #app h1")?.focus({ preventScroll: true });
  }
</script>

<Fenetre ouverte={m !== null} titre={m?.nom ?? ""} large onfermer={() => { void fermer(); }}>
  {#if m && p}
    <div class="page" data-un-module={m.id}>
      <div class="bande ilot" style:background={p.couleur}><Picto traces={p.picto} taille="4rem" /><p>{p.resume}</p></div>
      <Galerie {m} />
      <div class="deux">
        <section><h3>Pour qui</h3><p>{p.pour}</p></section>
        <section><h3>Pas utile pour</h3><p>{p.inutile}</p></section>
      </div>
      <section><h3>Comment ça marche</h3><ol>{#each p.etapes as t, i (i)}<li><span>{t}</span></li>{/each}</ol></section>
      {#if p.exemple}<section class="exemple ilot"><h3>Exemple</h3><p>{p.exemple}</p></section>{/if}
      {#if ecransDe(m.id).reglages}
        <section><h3>Réglages</h3>
          {#if actif}<Place {etat} ou="reglages" avec={{ etat }} seul={m.id} />{:else}<p class="doux">Ils s'affichent ici une fois le module activé.</p>{/if}
        </section>
      {/if}
      <div class="deux">
        <section><h3>Où le trouver</h3><ul>{#each p.ou as t (t)}<li>{t}</li>{/each}</ul></section>
        <section><h3>Ce que ça change</h3>
          {#if m.famille === "situation"}<p><b>Change le montant à déclarer.</b> Une fois utilisé, il ne peut plus être désactivé par erreur.</p>
          {:else if p.effet}<p><b>{p.effet.court}.</b> {p.effet.detail}</p>
          {:else}<p><b>Aucun effet sur la déclaration.</b> Le désactiver n'efface rien.</p>{/if}
        </section>
      </div>
      {#if p.sources.length}
        <section><h3>D'où viennent ces règles</h3>
          <ul class="petit">{#each p.sources as s (s.texte)}<li>{s.texte}. <b>{s.verifieLe ? `Vérifié le ${dateComplete(s.verifieLe as DateIso)}.` : "À vérifier."}</b>{#if s.adresse}<br /><span class="doux adresse">{s.adresse}</span>{/if}</li>{/each}</ul>
        </section>
      {/if}
    </div>
  {/if}
  {#snippet pied()}
    {#if m}
      <div class="commande"><Interrupteur nom={m.nom} {actif} decrit={retenu === null ? undefined : id} onchange={(v) => { void basculer(etat, m, v); }} />{#if retenu !== null}<p class="petit doux" {id}>{phraseUtilise(retenu)} Le retirer fausserait la déclaration.</p>{/if}</div>
      {#if ecran}<Bouton aria-haspopup="dialog" onclick={() => { exemple = true; }}>Voir avec l'exemple</Bouton>{/if}
    {/if}
  {/snippet}
</Fenetre>
<Fenetre ouverte={exemple && m !== null && ecran !== null} titre={`Exemple : ${m?.nom ?? ""}`} large onfermer={() => { exemple = false; }}>
  {#if m && ecran}<Demonstration {m} {ecran} jour={etat.instant} />{/if}
</Fenetre>

<style>
  .page{ display: grid; grid-template-columns: minmax(0, 1fr); gap: 1.4rem; }
  .bande{ display: flex; align-items: center; gap: 1.1rem; margin: 0 -1.2rem; padding: .9rem 1.4rem; }
  .bande p{ font-size: var(--t-moyen); font-weight: 650; }
  .deux{ display: grid; grid-template-columns: repeat(auto-fit, minmax(min(15rem, 100%), 1fr)); gap: 1.2rem; }
  section{ display: grid; grid-template-columns: minmax(0, 1fr); gap: .4rem; align-content: start; min-width: 0; }
  h3{ font-size: 1.15rem; }
  ol, ul{ display: grid; gap: .5rem; margin: 0; padding: 0; }
  ul{ gap: .25rem; padding-left: 1.2rem; }
  ol{ list-style: none; counter-reset: etape; }
  ol li{ counter-increment: etape; display: grid; grid-template-columns: 1.9rem minmax(0, 1fr); gap: .7rem; align-items: center; }
  ol li::before{ content: counter(etape); display: grid; place-content: center; width: 1.9rem; height: 1.9rem; border-radius: 50%; background: var(--surface-2); font-weight: 800; }
  .exemple{ padding: 1.1rem 1.3rem; border-radius: 1.15rem; background: #ffc93c; }
  .exemple p{ font-size: var(--t-moyen); }
  .adresse{ overflow-wrap: anywhere; user-select: text; }
  .commande{ display: flex; flex-wrap: wrap; align-items: center; gap: 0 .8rem; margin-right: auto; flex: 1 1 14rem; }
  .commande p{ flex: 1 1 12rem; }
  @media (forced-colors: active){ .exemple, .bande{ border: 1px solid; } }
</style>
