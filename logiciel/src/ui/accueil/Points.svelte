<script lang="ts">
  /** Une ligne entière est un bouton : le titre, ce qu'il en est, puis l'action. */
  import type { PointAffiche } from "./lecture.ts";
  const { points }: { points: readonly PointAffiche[] } = $props();
</script>

<ul>
  {#each points as p (p.cle)}
    <li><button type="button" onclick={p.aller}><span><b>{p.titre}</b> <span class="doux">{p.detail}</span></span><span class="action">{p.bouton}</span></button></li>
  {/each}
</ul>

<style>
  ul { list-style: none; margin: 0; padding: 0; }
  button { display: flex; align-items: center; justify-content: space-between; gap: var(--e-4); width: 100%; min-height: 3.4rem; padding: .6rem .5rem; border: 0; border-top: 1px solid var(--trait); border-radius: 0; background: transparent; text-align: left; transition: background-color .18s; }
  button:hover { background: var(--surface-2); }
  button:focus-visible { border-radius: var(--r-petit); }
  button > span:first-child { display: grid; min-width: 0; }
  .action { flex: none; font-family: var(--police-titre); font-weight: 700; text-decoration: underline; text-underline-offset: .2em; }
</style>
