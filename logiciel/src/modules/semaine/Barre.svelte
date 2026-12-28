<script lang="ts">
  /** Une barre et ses deux poignées. Pendant le geste, elle seule est redessinée. */
  import type { Creneau } from "../../core/modele.ts";
  import type { DateIso } from "../../core/types.ts";
  import { heure } from "../../ui/formats.ts";
  import { cleBord, pourcent, type Echelle } from "../../ui/saisie/jour/outils.ts";
  import { tirage } from "../../ui/saisie/jour/tirage.svelte.ts";
  import type { Barre } from "./trace.ts";

  interface Props { date: DateIso; barre: Barre; nom: string; e: Echelle; gras?: boolean; reunion?: boolean; lecture: boolean; ontirer: (ev: PointerEvent & { currentTarget: HTMLElement }, b: Barre, champ: keyof Creneau) => void }
  const { date, barre, nom, e, gras = false, reunion = false, lecture, ontirer }: Props = $props();
  const cles = $derived({ arrivee: cleBord({ date, ligne: barre.ligne, rang: barre.rang, champ: "arrivee" }), depart: cleBord({ date, ligne: barre.ligne, rang: barre.rang, champ: "depart" }) });
  const tenue = $derived({ arrivee: tirage.tient(cles.arrivee), depart: tirage.tient(cles.depart) });
  const a = $derived(tirage.heure(cles.arrivee, barre.ou[0])), b = $derived(tirage.heure(cles.depart, barre.ou[1]));
  const arrivee = $derived(tirage.heure(cles.arrivee, barre.c.arrivee)), depart = $derived(tirage.heure(cles.depart, barre.c.depart));
</script>

{#snippet poignee(champ: keyof Creneau)}
  <span role="presentation" class={["poignee", champ, { vide: barre.c[champ] === null, tenue: tenue[champ] }]} data-bord={cles[champ]} onpointerdown={(ev) => ontirer(ev, barre, champ)} oncontextmenu={(ev) => ev.preventDefault()}></span>
{/snippet}
<div class={["barre", { tiree: tenue.arrivee || tenue.depart, reunion }]} style:left={barre.large ? `${barre.large[0] * 100}%` : undefined} style:right={barre.large ? `${(1 - barre.large[1]) * 100}%` : undefined} style:top={`${pourcent(e, a)}%`} style:height={`${pourcent(e, b) - pourcent(e, a)}%`}>
  <div class={["fond", { ilot: !reunion, gras, "sans-arrivee": arrivee === null, "sans-depart": depart === null }]}></div>
  <div class={["mots", { ilot: !reunion, gras, "sans-arrivee": arrivee === null, "sans-depart": depart === null }]}>
    <div class="textes">
      <span class="h nombre">{arrivee === null ? "?" : heure(arrivee)}</span>
      {#if !barre.rang || reunion}<b>{nom}</b>{/if}
      <span class="h nombre">{depart === null ? "?" : heure(depart)}</span>
    </div>
  </div>
  {#if !lecture}{@render poignee("arrivee")}{@render poignee("depart")}{/if}
</div>

<style>
  .barre{ position: absolute; inset-inline: 0; min-height: 3px; transition: top .18s var(--courbe), height .18s var(--courbe); }
  .barre.tiree{ transition: none; z-index: 3; }
  .fond, .mots{ position: absolute; inset: 0; border-radius: .55rem; }
  .fond{ background: var(--couleur); }
  /* Au-dessus du pointillé de l'horaire habituel. */
  .mots{ container: barre / size; overflow: hidden; z-index: 2; }
  .fond.sans-depart{ background: linear-gradient(to bottom, var(--couleur) 45%, var(--papier) 92%); }
  .fond.sans-arrivee{ background: linear-gradient(to top, var(--couleur) 45%, var(--papier) 92%); }
  .fond.sans-depart.sans-arrivee{ background: var(--papier); }
  .fond.sans-depart, .fond.sans-arrivee{ box-shadow: inset 0 0 0 2px var(--alerte); }
  .sans-arrivee .h:first-child, .sans-depart .h:last-child{ font-size: 1.4rem; font-weight: 800; color: var(--alerte); }
  .textes{ height: 100%; display: flex; flex-direction: column; justify-content: space-between; align-items: center; padding: .5rem 1px; line-height: 1.1; white-space: nowrap; }
  .h{ font-size: .825rem; font-weight: 600; letter-spacing: -.02em; }
  .gras .h{ font-weight: 800; }
  .h, b{ background: var(--couleur); border-radius: .25rem; }
  .sans-arrivee .h:first-child, .sans-depart .h:last-child{ background: var(--papier); }
  b{ min-width: 0; max-width: 100%; overflow: hidden; text-overflow: ellipsis; font-size: .85rem; }
  .reunion{ z-index: 2; }
  .reunion .fond{ background: var(--encre); }
  .reunion .mots{ color: var(--sur-encre); --couleur: var(--encre); }
  .reunion .fond.sans-depart, .reunion .fond.sans-arrivee{ background: var(--papier); }
  .reunion .mots.sans-depart, .reunion .mots.sans-arrivee{ color: var(--encre); --couleur: var(--papier); }
  /* Beaucoup d'enfants le même jour : le texte se lit de haut en bas plutôt que d'être coupé. */
  @container barre (max-width: 2.95rem){ .h, b{ font-size: .75rem; letter-spacing: -.05em; } }
  @container barre (max-width: 2.3rem){ .h{ letter-spacing: -.075em; } .gras .h{ font-weight: 700; } }
  @container barre (max-width: 2.05rem){ .textes{ writing-mode: vertical-rl; flex-direction: row; width: 100%; line-height: 1; } .h, b{ font-size: .825rem; letter-spacing: 0; } b{ max-width: none; max-height: 100%; } .sans-arrivee .h:first-child, .sans-depart .h:last-child{ font-size: .82rem; line-height: 1; } }
  @container barre (max-height: 4rem) and (min-width: 2.05rem){ b{ display: none; } .reunion b{ display: block; } .reunion .h{ display: none; } .reunion .textes{ justify-content: center; } }
  @container barre (max-height: 7.5rem) and (max-width: 2.05rem){ b{ display: none; } }
  @container barre (max-height: 2.4rem) and (max-width: 2.05rem){ .textes{ display: none; } }
  @container barre (max-height: 2.4rem){ .textes{ padding-block: 0; justify-content: center; } .h + .h, b + .h{ display: none; } }

  /* Un peu décalées vers l'intérieur et l'extérieur : deux horaires qui se touchent gardent chacun leur poignée. */
  .poignee{ position: absolute; inset-inline: 0; height: min(1.4rem, 100%); cursor: ns-resize; z-index: 4; pointer-events: auto; }
  .arrivee{ top: 0; transform: translateY(-38%); --bord: 38%; }
  .depart{ bottom: 0; transform: translateY(38%); --bord: 62%; }
  .poignee::before{ content: ""; position: absolute; left: 50%; top: var(--bord); transform: translate(-50%, -50%); width: clamp(.9rem, 70%, 1.55rem); height: .5rem; border-radius: .3rem; background: var(--papier); border: 2px solid var(--encre); opacity: 0; }
  :global(.jour:hover) .poignee::before, :global(.jour.choisi) .poignee::before, .poignee.tenue::before, .poignee.vide::before{ opacity: 1; }
  .poignee:hover::before, .poignee.tenue::before{ background: var(--encre); height: .6rem; }
  .poignee.vide::before{ border-color: var(--alerte); }
  /* Au doigt : seulement sur le jour choisi, sinon on ne pourrait plus faire défiler la page. */
  :global(.jour.choisi) .poignee{ touch-action: none; }
  @media (any-pointer: coarse){ :global(.jour.choisi) .poignee{ height: min(2.2rem, 100%); } }
  @media (forced-colors: active){ .fond{ border: 1px solid; } .poignee::before{ background: ButtonText; } }
</style>
