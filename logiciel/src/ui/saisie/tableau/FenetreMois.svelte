<script lang="ts">
  /** Choisir un mois : douze cases par année, avec leur état. */
  import { tick, untrack } from "svelte";
  import { donneesAccueil } from "../../../core/accueil.ts";
  import { estDeclaree, moisVide, vivants } from "../../../core/contexte.ts";
  import { cleMois } from "../../../core/modele.ts";
  import { commence } from "../../../core/mois.ts";
  import { Bouton, BoutonRond, Fenetre, Icone } from "../../composants/index.ts";
  import { majuscule, moisAnnee, nomMois } from "../../formats.ts";
  import type { MoisOuvert } from "../ouvert.svelte.ts";
  const { ouvert, ouverte, onfermer }: { ouvert: MoisOuvert; ouverte: boolean; onfermer: () => void } = $props();

  // L'année affichée repart du mois ouvert à chaque ouverture.
  let annee = $derived.by(() => { void ouverte; return untrack(() => ouvert.annee); });
  const tous = $derived(vivants(ouvert.etat.dossier.mois)), ceMois = $derived(ouvert.ctx.aujourdhui.slice(0, 7)), cetteAnnee = $derived(Number(ceMois.slice(0, 4)));
  const connues = $derived(tous.filter(commence).map((m) => m.annee));
  // Une année de plus de chaque côté : reprendre un ancien mois, préparer le suivant.
  const min = $derived(Math.min(...connues, ouvert.annee, cetteAnnee) - 1), max = $derived(Math.max(...connues, ouvert.annee, cetteAnnee) + 1);
  const aFinir = $derived(ouverte ? donneesAccueil(ouvert.etat.dossier.mois, ouvert.ctx, ouvert.bareme, ouvert.etat.photos).moisAFinir[0] : undefined);

  type EtatMois = { readonly genre: "fait" | "a-finir" | "neutre"; readonly texte: string };
  function etatDe(a: number, n: number): EtatMois {
    const m = tous.find((x) => x.annee === a && x.mois === n) ?? moisVide(a, n, ""), cle = cleMois(a, n);
    if (m.cloture) return { genre: "fait", texte: "Clôturé" };
    if (estDeclaree(ouvert.etat.dossier.annees, a)) return { genre: "neutre", texte: "Année déclarée" };
    if (cle === ceMois) return { genre: "neutre", texte: "En cours" };
    if (cle > ceMois) return { genre: "neutre", texte: "À venir" };
    return commence(m) ? { genre: "a-finir", texte: "À finir" } : { genre: "neutre", texte: "Vide" };
  }
  const cases = $derived(Array.from({ length: 12 }, (_, i) => ({ n: i + 1, ...etatDe(annee, i + 1) })));

  let zone: HTMLElement | undefined = $state();
  async function changerAnnee(sens: 1 | -1, bouton: HTMLButtonElement): Promise<void> {
    annee += sens; await tick();
    if (bouton.disabled) zone?.querySelector<HTMLButtonElement>(".annee button:not(:disabled)")?.focus(); // au bout : le bouton pressé ne sert plus
  }
  function choisir(a: number, n: number): void {
    const meme = ouvert.annee === a && ouvert.numero === n;
    onfermer();
    if (!meme) ouvert.ouvrir(a, n);
  }
  /** Flèches : d'un mois à l'autre, trois par ligne. */
  function clavier(e: KeyboardEvent): void {
    const pas = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -3, ArrowDown: 3 }[e.key]; if (!pas) return;
    const l = [...(zone?.querySelectorAll<HTMLButtonElement>(".mois button") ?? [])], i = l.findIndex((x) => x === document.activeElement);
    if (i >= 0) { e.preventDefault(); l[i + pas]?.focus(); }
  }
</script>

<Fenetre {ouverte} titre="Choisir un mois" {onfermer}>
  <div class="zone" bind:this={zone}>
    <div class="annee">
      <BoutonRond nom="Année précédente" icone="precedent" disabled={annee <= min} onclick={(e) => { void changerAnnee(-1, e.currentTarget as HTMLButtonElement); }} />
      <b role="status" class="nombre">{annee}</b>
      <BoutonRond nom="Année suivante" icone="suivant" disabled={annee >= max} onclick={(e) => { void changerAnnee(1, e.currentTarget as HTMLButtonElement); }} />
    </div>
    <!-- svelte-ignore a11y_no_static_element_interactions (les flèches passent d'un vrai bouton à l'autre) -->
    <div class="mois" onkeydown={clavier}>
      {#each cases as c (c.n)}
        {const ici = $derived(annee === ouvert.annee && c.n === ouvert.numero)}
        <button type="button" class={[c.genre, { ici }]} aria-current={ici ? "date" : undefined} data-premier={ici || undefined} onclick={() => choisir(annee, c.n)}>
          <b>{majuscule(nomMois(c.n))}</b><span>{#if c.genre === "fait"}<Icone nom="valide" taille="1em" />{/if}{c.texte}</span>
        </button>
      {/each}
    </div>
    {#if aFinir}<div><Bouton onclick={() => choisir(aFinir.annee, aFinir.mois)}>Mois à finir : {moisAnnee(aFinir.annee, aFinir.mois)}</Bouton></div>{/if}
  </div>
</Fenetre>

<style>
  .zone{ display: grid; gap: .9rem; }
  .annee{ display: flex; justify-content: center; align-items: center; gap: 1.3rem; }
  .annee b{ min-width: 5.5rem; text-align: center; font-family: var(--police-titre); font-weight: 800; font-size: 1.75rem; }
  .mois{ display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .6rem; }
  .mois button{ display: grid; align-content: center; min-height: 3.9rem; padding: .5rem .8rem; border: 1px solid transparent; border-radius: .85rem; background: var(--surface-2); text-align: left; }
  .mois button:hover{ background: var(--survol); }
  .mois b{ font-family: var(--police-titre); font-size: var(--t-moyen); overflow-wrap: anywhere; }
  .mois span{ display: inline-flex; align-items: center; gap: .25rem; font-size: var(--t-petit); color: var(--doux); }
  .fait span{ color: var(--ok); font-weight: 700; }
  .a-finir span{ color: var(--alerte); font-weight: 700; }
  .mois button.ici{ background: var(--encre); color: var(--sur-encre); }
  .ici span{ color: inherit; }
  @media (forced-colors: active){ .mois button{ border-color: ButtonBorder; } .mois button.ici{ forced-color-adjust: none; background: Highlight; color: HighlightText; } }
</style>
