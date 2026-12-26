<script lang="ts">
  import { untrack } from "svelte";
  import { animer, mouvementPermis } from "../affichage.ts";
  import type { CleEtape } from "./Etapes.svelte";
  import { point, type Trajet } from "./trajet.ts";

  /**
   * À poser une seule fois dans la page Saisie et à garder en place : changer `etape` le fait rouler
   * jusqu'au nouvel arrêt, en avant ou en arrière. Purement décoratif.
   */
  interface Props {
    etape: CleEtape;
    /** Part des semaines relues, de 0 à 1 : le train approche du premier arrêt. */
    avancement?: number;
    /** Wagon chargé quand l'étape est terminée. */
    presences?: boolean;
    salaire?: boolean;
    cloture?: boolean;
  }
  let { etape, avancement = 0, presences = false, salaire = false, cloture = false }: Props = $props();
  const but = $derived(etape === "bilan" ? 1 : etape === "salaire" ? 0.78 : 0.45 * Math.min(1, Math.max(0, avancement)));

  let voie: HTMLElement | undefined = $state();
  let train: SVGSVGElement | undefined = $state();
  /** Position de 0 à 1 : elle reste juste quand la fenêtre change de taille. */
  let x = $state(untrack(() => but));
  let sens = $state<"avant" | "arriere" | null>(null);
  let course = $state(0);
  let demande = 0, trajet: (Trajet & { readonly debut: number }) | null = null;

  const longueur = (): number => Math.max(1, (voie?.clientWidth ?? 0) - (train?.clientWidth ?? 0) * 1.33);

  function rouler(vers: number): void {
    const maintenant = performance.now(), ici = trajet ? point(trajet, maintenant - trajet.debut) : { x, vitesse: 0 };
    cancelAnimationFrame(demande);
    trajet = null;
    course = longueur();
    const ecart = Math.abs(vers - ici.x) * course;
    if (!mouvementPermis() || (ecart < 1 && ici.vitesse === 0)) { x = vers; sens = null; return; }
    trajet = { de: ici.x, vers, vitesse: ici.vitesse, duree: Math.min(1500, 700 + ecart * 1.1), debut: maintenant };
    sens = vers >= ici.x ? "avant" : "arriere";
    demande = requestAnimationFrame(image);
  }
  function image(t: number): void {
    if (!trajet) return;
    const p = point(trajet, t - trajet.debut);
    if (t - trajet.debut >= trajet.duree || !mouvementPermis()) { x = trajet.vers; trajet = null; sens = null; return; }
    x = Math.min(1, Math.max(0, p.x));
    demande = requestAnimationFrame(image);
  }
  let premier = true;
  $effect(() => {
    const vers = but;
    untrack(() => { if (premier) { premier = false; course = longueur(); } else rouler(vers); });
  });
  $effect(() => () => cancelAnimationFrame(demande));

  const sauter = (e: Event): void => { animer(e.currentTarget as Element, [{ transform: "none" }, { transform: "translateY(-3px) rotate(-.6deg)", offset: 0.3 }, { transform: "rotate(.5deg)", offset: 0.65 }, { transform: "none" }], { duration: 500, easing: "ease-in-out" }); };
</script>

{#snippet roue(cx: number, r: number)}
  <g class="roue" style:transform-origin={`${cx}px 50px`}><circle {cx} cy="50" {r} fill="#201b2e" /><path d={`M${cx - r + 3} 50h${2 * r - 6}M${cx} ${50 - r + 3}v${2 * r - 6}`} stroke="#ffd45e" stroke-width="2.4" /></g>
{/snippet}

<div class="voie" aria-hidden="true" bind:this={voie} data-roule={sens} style:--x={x.toFixed(5)} style:--tour={`${(x * course * 5).toFixed(1)}deg`}>
  <!-- svelte-ignore a11y_no_static_element_interactions (clin d'œil au survol, sans fonction) -->
  <svg class="train" viewBox="0 0 250 62" bind:this={train} onpointerenter={sauter}>
    <path d="M58 42h14M140 42h14" stroke="#201b2e" stroke-width="4" />
    <g class={["charge", { vide: !salaire }]}><circle cx="31" cy="21" r="12" fill="#ffd45e" /><path d="M35.5 15a7 7 0 1 0 0 12M23 19h10M23 23h9" stroke="#201b2e" stroke-width="2.6" fill="none" /></g>
    <path d="M4 30h54v14a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z" fill="#fff" />
    {@render roue(17, 9)}{@render roue(45, 9)}
    <g class={["charge", { vide: !presences }]}><path d="M80 12h22v20H80z" fill="#ff7a5c" /><path d="M106 32a13 13 0 0 1 26 0z" fill="#8bd9b0" /></g>
    <path d="M72 30h68v14a4 4 0 0 1-4 4H76a4 4 0 0 1-4-4z" fill="#ffd45e" />
    {@render roue(88, 9)}{@render roue(124, 9)}
    <path d="M154 10h34v38h-34z" fill="#ff7a5c" /><path d="M160 17h20v12h-20z" fill="#fff4d1" /><path d="M150 6h42v6h-42z" fill="#201b2e" /><path d="M188 24h38a12 12 0 0 1 12 12v12h-50z" fill="#ff7a5c" /><path d="M208 8h12v17h-12z" fill="#201b2e" /><path d="M204 4h20v6h-20z" fill="#201b2e" />
    {@render roue(168, 11)}{@render roue(200, 9)}{@render roue(225, 9)}
    <circle class="fumee" cx="214" cy="-2" r="6" fill="#fff" /><circle class="fumee deux" cx="214" cy="-2" r="4" fill="#fff" />
  </svg>
  <svg class="gare" viewBox="0 0 74 62">
    <path d="M10 28h50v32H10z" fill="#fff" /><path d="m4 30 31-24 31 24z" fill="#201b2e" /><path d="M28 60V44a7 7 0 0 1 14 0v16z" fill="#ff7a5c" />
    <path d="M64 60V14" stroke="#201b2e" stroke-width="3" /><path class="drapeau" d="M64 14h-15l4 5-4 5h15z" fill={cloture || (presences && salaire) ? "#ffd45e" : "#cfe3ff"} />
  </svg>
</div>

<style>
  .voie{ --h: 3.65rem; flex: 0 0 100%; position: relative; height: var(--h); margin: .1rem 0 0; }
  .voie::after{ content: ""; position: absolute; inset: auto 0 0; height: 4px; border-radius: 2px; background: color-mix(in oklab, var(--encre) 55%, transparent); }
  svg{ position: absolute; bottom: 3px; height: var(--h); overflow: visible; }
  /* Largeurs tirées des dessins : 250 et 74 pour 62 de haut. */
  .train{ width: calc(var(--h) * 250 / 62); left: calc(var(--x) * (100% - var(--h) * 324 / 62 - .75rem)); }
  .gare{ width: calc(var(--h) * 74 / 62); right: .25rem; }
  .roue{ transform-box: view-box; transform: rotate(var(--tour)); }
  .charge{ transform-box: fill-box; transform-origin: 50% 100%; transition: opacity .25s, transform .5s var(--rebond); }
  .vide{ opacity: 0; transform: scale(.5); }
  .drapeau{ transition: fill .4s; }
  .fumee{ opacity: 0; transform-box: fill-box; }
  [data-roule] .fumee{ animation: fumee .9s ease-out 1; }
  [data-roule] .deux{ animation-delay: .22s; }
  @keyframes fumee{ 0%{ opacity: 0; transform: none; } 25%{ opacity: .95; } 100%{ opacity: 0; transform: translate(-22px, -22px); } }
  @container (max-width: 58rem){ .voie{ --h: 2.8rem; } }
  @media (max-height: 700px){ .voie{ --h: 2.8rem; } }
</style>
