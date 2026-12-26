<script lang="ts">
  /** Frise horizontale d'un enfant, à tirer comme les barres de la semaine. Décorative pour la lecture à voix haute : les champs disent la même chose. */
  import { horaireHabituel, horaireType, memesCreneaux } from "../../../core/horaires.ts";
  import type { Creneau, Jour } from "../../../core/modele.ts";
  import { peutQuitter } from "../../composants/index.ts";
  import { heure } from "../../formats.ts";
  import type { MoisOuvert } from "../ouvert.svelte.ts";
  import { cleBord, creneauxDe, echelle, limites, lignes, placer, poserHeure, pourcent, type Bord, type Ligne } from "./outils.ts";
  import { tirage } from "./tirage.svelte.ts";

  interface Props { ouvert: MoisOuvert; jour: Jour; ligne: Ligne; habituel: Creneau | null; propose: Creneau | null; lecture: boolean }
  const { ouvert, jour, ligne, habituel, propose, lecture }: Props = $props();
  let piste: HTMLElement | undefined = $state();

  const enfants = $derived(ouvert.etat.dossier.enfants), creneaux = $derived(ligne.presence.absent ? [] : ligne.presence.creneaux);
  /** Une ligne facultative encore vide n'est pas dessinée. */
  const barres = $derived(creneaux.flatMap((c, rang) => (rang && c.arrivee === null && c.depart === null ? [] : [{ rang, c, ou: placer(c, rang ? null : propose) }])));
  // La même échelle pour tous les enfants du jour.
  const e = $derived(echelle(lignes(jour, enfants).flatMap((l) => {
    const h = l.enfant && horaireHabituel(l.enfant, jour.date);
    return [...(h ? placer(h, null) : []), ...(l.presence.absent ? [] : l.presence.creneaux.flatMap((c, i) => placer(c, i || !l.enfant ? null : horaireType(l.enfant, jour.date))))];
  })));
  const heures = $derived((e.a - e.de) / 60);
  const bord = (rang: number, champ: keyof Creneau): Bord => ({ date: jour.date, ligne: ligne.cle, rang, champ });

  function tirer(ev: PointerEvent & { currentTarget: HTMLElement }, rang: number, champ: keyof Creneau, ou: number): void {
    if (ev.button || !ev.isPrimary || !piste) return;
    ev.preventDefault();
    if (!peutQuitter()) return;
    const b = bord(rang, champ), l = creneauxDe(ouvert.mois.jours.find((j) => j.date === jour.date) ?? null, ligne.cle, enfants), [min, max] = limites(l, rang, champ, ou);
    tirage.debuter(ev, { bord: b, depuis: ou, limites: [Math.max(min, e.de), Math.min(max, e.a)], manque: l[rang]?.[champ] == null, axe: "x", minutesParPixel: (e.a - e.de) / piste.getBoundingClientRect().width,
      fin: (v) => { tirage.fermer(); if (v !== null) poserHeure(ouvert, b, v); } });
  }
</script>

{#snippet poignee(rang: number, champ: keyof Creneau, ou: number, vide: boolean)}
  {const cle = $derived(cleBord(bord(rang, champ)))}
  <span role="presentation" class={["poignee", { vide, tenue: tirage.tient(cle) }]} style:left={`${pourcent(e, tirage.heure(cle, ou))}%`} data-bord={cle} onpointerdown={(ev) => tirer(ev, rang, champ, ou)}></span>
  {#if tirage.tient(cle)}<span class={["bulle nombre", { ilot: tirage.minute, minute: tirage.minute }]} style:left={`clamp(4.5rem, ${pourcent(e, tirage.valeur)}%, 100% - 4.5rem)`}>{heure(tirage.valeur)}{tirage.minute ? " · à la minute" : ""}</span>{/if}
{/snippet}

<div class="frise" aria-hidden="true">
  <div class="axe nombre">{#each { length: heures + 1 }, i (i)}<span class={{ impaire: i % 2 }} style:left={`${(i / heures) * 100}%`}>{e.de / 60 + i}h</span>{/each}</div>
  <div class="piste" bind:this={piste} style:--n={heures}>
    {#each barres as { rang, c, ou } (rang)}
      {const a = $derived(tirage.heure(cleBord(bord(rang, "arrivee")), ou[0]))}{const b = $derived(tirage.heure(cleBord(bord(rang, "depart")), ou[1]))}
      <span class={["barre", { "sans-arrivee": c.arrivee === null, "sans-depart": c.depart === null }]} style:left={`${pourcent(e, a)}%`} style:width={`${pourcent(e, b) - pourcent(e, a)}%`}></span>
    {/each}
    {#if habituel && habituel.arrivee !== null && habituel.depart !== null && !memesCreneaux(creneaux, [habituel])}
      <span class="habituel" style:left={`${pourcent(e, habituel.arrivee)}%`} style:width={`${pourcent(e, habituel.depart) - pourcent(e, habituel.arrivee)}%`}></span>
    {/if}
    {#if !lecture}{#each barres as { rang, c, ou } (rang)}
      {@render poignee(rang, "arrivee", ou[0], c.arrivee === null)}{@render poignee(rang, "depart", ou[1], c.depart === null)}
    {/each}{/if}
  </div>
</div>

<style>
  .frise{ display: none; margin: .5rem 1.7rem 0; user-select: none; -webkit-user-select: none; }
  @container carte (min-width: 30rem){ .frise{ display: block; } }
  .axe{ position: relative; height: 1.4rem; font-size: var(--t-note); color: var(--doux); }
  .axe span{ position: absolute; transform: translateX(-50%); }
  @container carte (max-width: 40rem){ .axe .impaire{ display: none; } }
  .piste{ position: relative; height: 2.5rem; border-radius: .6rem; background: repeating-linear-gradient(to right, color-mix(in oklab, var(--encre) 22%, transparent) 0 1px, transparent 1px calc(100% / var(--n))), var(--surface-2); }
  .barre{ position: absolute; top: .3rem; bottom: .3rem; border-radius: .5rem; background: var(--couleur); }
  .sans-depart{ background: linear-gradient(to right, var(--couleur) 50%, var(--papier) 96%); box-shadow: inset 0 0 0 2px var(--alerte); }
  .sans-arrivee{ background: linear-gradient(to left, var(--couleur) 50%, var(--papier) 96%); box-shadow: inset 0 0 0 2px var(--alerte); }
  .sans-depart.sans-arrivee{ background: var(--papier); }
  .habituel{ position: absolute; inset-block: 0; border: 2px dashed color-mix(in oklab, var(--couleur) 45%, var(--encre)); border-radius: .6rem; pointer-events: none; }
  .poignee{ position: absolute; inset-block: -.25rem; width: 1.9rem; transform: translateX(-50%); cursor: ew-resize; touch-action: none; display: grid; place-content: center; }
  .poignee::before{ content: ""; width: .75rem; height: 2rem; border-radius: .4rem; background: var(--papier); border: 2px solid var(--encre); }
  .poignee.vide::before{ border-color: var(--alerte); }
  .poignee:hover::before, .poignee.tenue::before{ background: var(--encre); }
  .bulle{ position: absolute; z-index: 4; bottom: calc(100% + .35rem); transform: translateX(-50%); background: var(--encre); color: var(--sur-encre); font-weight: 800; font-size: 1.12rem; padding: .3rem .7rem; border-radius: .6rem; white-space: nowrap; pointer-events: none; }
  .bulle.minute{ background: var(--ok); }
  @media (any-pointer: coarse){ .poignee{ width: 2.6rem; } }
  @media (forced-colors: active){ .piste, .barre{ border: 1px solid; } .poignee::before{ background: ButtonText; } }
</style>
