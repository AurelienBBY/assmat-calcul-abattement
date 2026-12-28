<script lang="ts">
  import type { Creneau } from "../../core/modele.ts";
  import type { Minutes } from "../../core/types.ts";
  import { jourSemaine } from "../../core/calendrier.ts";
  import { jourDu } from "../../core/contexte.ts";
  import { horaireHabituel } from "../../core/horaires.ts";
  import type { Note } from "../ecrans.ts";
  import type { MoisOuvert } from "../../ui/saisie/ouvert.svelte.ts";
  import { creneauxDe, decrire, limites, lignes, nomBord, pourcent, poserHeure, type Echelle } from "../../ui/saisie/jour/outils.ts";
  import { tirage } from "../../ui/saisie/jour/tirage.svelte.ts";
  import BarreHoraire from "./Barre.svelte";
  import Bulle from "./Bulle.svelte";
  import type { Barre, JourTrace } from "./trace.ts";

  interface Props {
    ouvert: MoisOuvert;
    trace: JourTrace;
    e: Echelle;
    /** Résultats des modules pour ce jour. */
    notes: readonly Note[];
    choisi: boolean;
    /** Place du jour dans la semaine : la bulle s'ouvre du côté où il y a de la place. */
    aGauche: boolean;
    onchoisir: (e: MouseEvent) => void;
    ontouche: (e: KeyboardEvent) => void;
    ontirer: (ev: PointerEvent & { currentTarget: HTMLElement }, b: Barre, champ: keyof Creneau) => void;
  }
  const { ouvert, trace: t, e, notes, choisi, aGauche, onchoisir, ontouche, ontirer }: Props = $props();
  const JOURS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"] as const;

  const enfants = $derived(ouvert.etat.dossier.enfants), lecture = $derived(ouvert.verrou !== null), nom = $derived(JOURS[jourSemaine(t.date)] ?? "");
  const colonnes = $derived(t.colonnes.length + (t.aCote ? 1 : 0)), sup = $derived(notes.map((n) => n.moyen).filter(Boolean).join(" ")), dit = $derived(notes.map((n) => n.long).filter(Boolean).join(", ")), horaires = $derived(ouvert.etat.modules.horaires);
  const note = $derived(t.etat.genre === "a-completer" ? "à compléter" : sup ? sup : t.etat.genre === "modifie" ? "modifié" : "");
  const bulle = $derived.by(() => {
    const b = tirage.bord; if (!b || b.date !== t.date || lecture) return null;
    const rang = t.colonnes.findIndex((c) => c.cle === b.ligne), barre = (t.colonnes[rang]?.barres ?? t.annexes.filter((x) => x.ligne === b.ligne)).find((x) => x.rang === b.rang);
    if (!barre) return null;
    const pos = barre.ou[b.champ === "arrivee" ? 0 : 1], jour = jourDu(ouvert.mois, t.date), enfant = jour ? lignes(jour, enfants).find((l) => l.cle === b.ligne)?.enfant : null;
    const [g0, d0] = rang < 0 && !t.aCote ? [0, 1] : [(rang < 0 ? colonnes - 1 : rang) / colonnes, (rang < 0 ? colonnes : rang + 1) / colonnes];
    const [g1, d1] = barre.large ?? [0, 1], g = g0 + (d0 - g0) * g1, d = g0 + (d0 - g0) * d1;
    return { b, g, d, pos, valeur: barre.c[b.champ], autre: barre.c[b.champ === "arrivee" ? "depart" : "arrivee"], habituelle: enfant && !b.rang ? horaireHabituel(enfant, t.date)?.[b.champ] ?? null : null, limites: limites(creneauxDe(jour, b.ligne, enfants), b.rang, b.champ, pos), nom: nomBord(jour, b, enfants) };
  });
  /** À mi-hauteur de la poignée, sans sortir de la colonne. */
  const haut = $derived(bulle ? pourcent(e, tirage.enCours ? tirage.valeur : bulle.pos) : 0);
</script>

<div class={["jour", t.etat.genre, { choisi, bulle: bulle !== null }]} data-jour={t.date}>
  <button type="button" class="choix" tabindex={choisi ? 0 : -1} aria-pressed={choisi} aria-describedby={choisi ? "aide-clavier" : undefined} aria-label={`${decrire(t.jour, t.date, t.etat, enfants, horaires)}${dit ? `, ${dit}` : ""}`} onclick={onchoisir} onkeydown={ontouche}>
    <span class="tete"><small><span class="long">{nom}</span><span class="court">{nom.slice(0, 3)}</span></small> <b class="nombre">{Number(t.date.slice(8))}</b><em>{note}</em></span>
  </button>
  <div class="corps">
    <div class={["traits", { serre: colonnes > 2 }]} aria-hidden="true">
      {#each t.colonnes as c (c.cle)}
        <div class="colonne" style:--couleur={c.couleur}>
          {#if c.absence}
            <div class="absence" style:top={`${pourcent(e, c.absence.ou[0])}%`} style:height={`${pourcent(e, c.absence.ou[1]) - pourcent(e, c.absence.ou[0])}%`}><div class="mots"><b>{c.nom}</b><span>{c.absence.texte}</span></div></div>
          {/if}
          {#each c.barres as barre (barre.rang)}<BarreHoraire date={t.date} {barre} nom={c.nom} {e} gras={c.ecart} {lecture} {ontirer} />{/each}
          {#if c.habituel}<div class="usage" style:top={`${pourcent(e, c.habituel[0])}%`} style:height={`${pourcent(e, c.habituel[1]) - pourcent(e, c.habituel[0])}%`}></div>{/if}
        </div>
      {/each}
      {#if t.annexes.length}
        <div class={["colonne", { dessus: !t.aCote }]}>{#each t.annexes as barre (`${barre.ligne}|${barre.rang}`)}<BarreHoraire date={t.date} {barre} nom={barre.nom} {e} reunion {lecture} {ontirer} />{/each}</div>
      {/if}
      {#if !t.colonnes.length && !t.annexes.length}<div class="rien"><span>{t.etat.genre === "modifie" ? "Personne" : t.etat.texte}</span></div>{/if}
    </div>
    {#if bulle}
      {const x = $derived(bulle)}
      <div class={["place", { gauche: aGauche }]} style:--haut={`${haut}%`} style:left={aGauche ? undefined : `calc(${x.d * 100}% + .5rem)`} style:right={aGauche ? `calc(${(1 - x.g) * 100}% + .5rem)` : undefined}>
        <Bulle nom={x.nom} valeur={x.valeur} autre={x.autre} champ={x.b.champ} habituelle={x.habituelle} limites={x.limites} onregler={(v: Minutes) => poserHeure(ouvert, x.b, v)} />
      </div>
    {/if}
  </div>
</div>

<style>
  .jour{ container: jour / inline-size; position: relative; min-width: 0; border-radius: .85rem; background: var(--surface-2); padding-bottom: .75rem; }
  .jour.bulle{ z-index: 6; }
  .jour:hover{ box-shadow: 0 0 0 2px var(--doux); }
  .jour.a-completer{ background: var(--papier); box-shadow: inset 0 0 0 3px var(--alerte); }
  .jour.choisi{ background: var(--papier); box-shadow: inset 0 0 0 3px var(--encre); }
  .choix{ position: absolute; inset: 0; width: 100%; padding: 0; border: 0; border-radius: inherit; background: transparent; text-align: left; display: block; }
  .choix:focus-visible{ z-index: 5; }
  .tete{ position: absolute; inset: 0 0 auto; height: 3.65rem; padding: .4rem .55rem 0; border-radius: .85rem .85rem 0 0; line-height: 1.2; }
  .choisi .tete{ background: var(--encre); color: var(--sur-encre); }
  small{ font-size: .825rem; color: var(--doux); }
  .choisi small, .choisi em, .choisi.a-completer em{ color: inherit; }
  .court{ display: none; }
  .tete b{ font-size: 1.24rem; font-family: var(--police-titre); }
  em{ display: block; font-style: normal; font-size: .825rem; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .a-completer em{ color: var(--alerte); }
  .corps{ position: relative; margin: 4.35rem .4rem 0; height: calc(var(--n) * var(--heure)); background: repeating-linear-gradient(to bottom, color-mix(in oklab, var(--encre) 16%, transparent) 0 1px, transparent 1px var(--heure)); pointer-events: none; }
  .traits{ position: absolute; inset: 0; display: flex; gap: .24rem; }
  .serre{ gap: 2px; }
  .colonne{ position: relative; flex: 1 1 0; min-width: 0; }
  .dessus{ position: absolute; inset: 0; }
  .usage{ position: absolute; z-index: 1; inset-inline: 0; border: 2px dashed color-mix(in oklab, var(--couleur) 45%, var(--encre)); border-radius: .55rem; }
  .absence{ position: absolute; inset-inline: 0; container: absence / size; border-radius: .55rem; background: repeating-linear-gradient(45deg, color-mix(in oklab, var(--couleur) 45%, var(--papier)) 0 6px, var(--papier) 6px 12px); box-shadow: inset 0 0 0 1px var(--couleur); overflow: hidden; }
  .mots{ height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: .2rem; font-size: .825rem; line-height: 1.15; }
  .mots > *{ max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; background: var(--papier); border-radius: .25rem; padding: 1px 3px; }
  @container absence (max-width: 3.4rem){ .mots{ writing-mode: vertical-rl; flex-direction: row; width: 100%; } .mots > *{ max-width: none; padding: 3px 1px; } }
  .rien{ position: absolute; inset: 0; display: grid; place-content: center; text-align: center; border-radius: .55rem; padding: .3rem; font-weight: 700; }
  .rien span{ background: var(--papier); border-radius: .35rem; padding: .1rem .4rem; }
  .ferme .rien{ background: repeating-linear-gradient(45deg, color-mix(in oklab, var(--encre) 16%, var(--papier)) 0 7px, var(--papier) 7px 14px); }
  .a-completer .rien{ color: var(--alerte); border: 2px dashed var(--alerte); }
  .a-venir .rien{ color: var(--doux); }
  .place{ position: absolute; z-index: 9; top: clamp(3.4rem, var(--haut), calc(100% - 3.4rem)); transform: translateY(-50%); }
  @container jour (max-width: 6.6rem){ .long{ display: none; } .court{ display: inline; } }
  @container jour (max-width: 6rem){ .tete{ padding-inline: .45rem .2rem; } em{ font-size: .75rem; letter-spacing: -.03em; } }
  @container jour (max-width: 5.2rem){ .rien{ writing-mode: vertical-rl; } }
  @container semaine (max-width: 47rem){
    .tete{ padding-inline: .3rem; } em{ font-size: .75rem; letter-spacing: -.05em; } .corps{ margin-inline: .2rem; }
  }
  @media (forced-colors: active){
    .jour, .absence, .rien{ border: 1px solid; }
    .jour.choisi{ outline: 3px solid Highlight; }
    .choisi .tete{ forced-color-adjust: none; background: Highlight; color: HighlightText; }
  }
</style>
