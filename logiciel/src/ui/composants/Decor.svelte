<script lang="ts">
  import { animer, type Page } from "../affichage.ts";

  /** Dessin du bandeau. La page Saisie n'en a pas : son décor est le Train. */
  interface Props { page: Page; soir?: boolean; clotures?: readonly boolean[] }
  let { page, soir = false, clotures = [] }: Props = $props();

  const douze = $derived(Array.from({ length: 12 }, (_, k) => clotures[k] === true));
  const angle = $derived(-90 + 15 * douze.filter(Boolean).length);
  const COULEURS = ["#ff7a5c", "#201b2e", "#ffffff", "#5aa9ff"];
  const pt = (k: number) => { const t = Math.PI * k / 11; return { cx: (270 - 92 * Math.cos(t)).toFixed(1), cy: (146 - 92 * Math.sin(t)).toFixed(1) }; };

  const balancer = (e: Event): void => { animer(e.currentTarget as Element, [0, 9, -6, 3.5, -1.5, 0].map((a, k) => ({ transform: `rotate(${a}deg)`, offset: [0, 0.18, 0.42, 0.65, 0.84, 1][k] ?? 1 })), { duration: 2500, easing: "ease-in-out" }); };
  const sauter = (e: Event): void => { animer(e.currentTarget as Element, [{ transform: "scale(.5)" }, { transform: "scale(1.18)", offset: 0.6 }, { transform: "none" }], { duration: 500 }); };
  const pencher = (e: Event): void => { animer(e.currentTarget as Element, [{ transform: "none" }, { transform: "rotate(-7deg)", offset: 0.25 }, { transform: "rotate(5deg)", offset: 0.6 }, { transform: "none" }], { duration: 700, easing: "ease-in-out" }); };
</script>

<!-- svelte-ignore a11y_no_static_element_interactions (le dessin bouge un peu au survol, sans fonction) -->
{#if page === "accueil"}
  <svg class={["mobile", { soir }]} viewBox="0 0 760 440" aria-hidden="true">
    <g class="soleil"><circle cx="560" cy="440" r="300" fill="#ffc93c" /><circle cx="560" cy="440" r="205" fill="#ff9d2e" /></g>
    <path d="M380-10v40M200 60q180-60 380 0" stroke="#201b2e" stroke-width="7" fill="none" stroke-linecap="round" />
    <g class="pend un" onpointerenter={balancer}><path d="M212 58v92" stroke="#201b2e" stroke-width="4" /><path class="lune" d="M250 206a52 52 0 1 1-46-74 42 42 0 0 0 46 74z" fill="#fff4d1" /></g>
    <g class="pend deux" onpointerenter={balancer}><path d="M330 36v150" stroke="#201b2e" stroke-width="4" /><path d="m330 184 17 36 39 5-29 27 8 39-35-20-35 20 8-39-29-27 39-5z" fill="#ffd45e" /></g>
    <g class="pend trois" onpointerenter={balancer}><path d="M456 34v66" stroke="#201b2e" stroke-width="4" /><path d="M400 160q-4-34 32-36 14-30 48-14 38-6 38 28 22 6 16 32H404q-12-2-4-10z" fill="#fff" /></g>
    <g class="pend quatre" onpointerenter={balancer}><path d="M576 58v128" stroke="#201b2e" stroke-width="4" /><g transform="translate(576 240)"><path d="M-66 6q0-34 40-34h30q-14-50 24-54t40 34l22 8-22 14q6 72-58 78-72 4-76-46z" fill="#5aa9ff" /><circle cx="36" cy="-50" r="6" fill="#201b2e" /><path d="m66-46 26 8-24 14z" fill="#ff7a5c" /><path d="M-40 4q20 32 52 6-4 34-30 30t-22-36z" fill="#2f7fe0" /></g></g>
  </svg>
{:else if page === "annees"}
  <!-- Les douze points sont les mois, pleins quand ils sont clôturés ; l'aiguille montre l'avancement. -->
  <svg class="bande" viewBox="0 0 420 150" aria-hidden="true">
    <g class="points">
      {#each douze as fait, k (k)}
        <circle class="point" style:--s={k} {...pt(k)} r={fait ? 13 : 10} fill={fait ? COULEURS[k % 4] : "none"} stroke={fait ? "none" : "#201b2e"} stroke-width="4" onpointerenter={sauter} />
      {/each}
    </g>
    <path class="demi" d="M206 150a64 64 0 0 1 128 0z" fill="#ff9d2e" />
    <path class="aiguille" style:transform={`rotate(${angle}deg)`} d="M270 146v-44" stroke="#201b2e" stroke-width="8" stroke-linecap="round" />
  </svg>
{:else if page === "parametres"}
  <svg class="bande" viewBox="0 0 420 150" aria-hidden="true">
    <g class="cube" style:--s={0} style:--r="-5deg" onpointerenter={pencher}><path d="M150 74h76v76h-76z" fill="#ff7a5c" /></g>
    <g class="cube" style:--s={1} style:--r="4deg" onpointerenter={pencher}><path d="M226 74h62v76h-62z" fill="#ffd45e" /><circle cx="257" cy="112" r="17" fill="#201b2e" /></g>
    <g class="cube" style:--s={2} style:--r="3deg" onpointerenter={pencher}><path d="M288 150a48 48 0 0 1 96 0z" fill="#5aa9ff" /></g>
    <g class="cube" style:--s={3} style:--r="-14deg" onpointerenter={pencher}><path d="m150 74 38-46 38 46z" fill="#201b2e" /></g>
    <g class="cube" style:--s={4} style:--r="16deg" onpointerenter={pencher}><path d="M236 24h42v50h-42z" fill="#fff" transform="rotate(8 257 50)" /></g>
  </svg>
{/if}

<style>
  svg{ display: block; height: 100%; width: auto; }
  svg g{ pointer-events: auto; }
  .pend, .aiguille, .points{ transform-box: view-box; }
  .un{ transform-origin: 212px 58px; } .deux{ transform-origin: 330px 36px; --n: 1; } .trois{ transform-origin: 456px 34px; --n: 2; } .quatre{ transform-origin: 576px 58px; --n: 3; }
  .points, .aiguille{ transform-origin: 270px 146px; }
  .point{ transform-box: fill-box; transform-origin: center; }
  .cube, .demi{ transform-box: fill-box; transform-origin: 50% 100%; }

  /* Le soir : le soleil est bas et la lune éclairée. */
  .soir .soleil{ transform: translateY(150px); }
  .soir .lune{ filter: drop-shadow(0 0 16px #fff4d1); }

  /* Suivi du défilement et de la souris (voir `vivant`). */
  .soleil{ translate: calc(var(--mx, 0) * -7px) calc(var(--sc, 0) * 120px); transition: translate .35s ease-out, transform .9s var(--courbe); }
  .pend{ rotate: calc(var(--mx, 0) * 2.5deg + var(--sc, 0) * -9deg); transition: rotate .5s var(--rebond); }
  .points{ rotate: calc(var(--sc, 0) * 34deg + var(--mx, 0) * 2deg); transition: rotate .3s ease-out; }
  .demi{ scale: calc(1 - var(--sc, 0) * .25); }
  .cube{ rotate: calc(var(--sc, 0) * var(--r)); translate: calc(var(--mx, 0) * var(--s) * 1.2px) 0; transition: rotate .3s ease-out, translate .3s ease-out; }
  .aiguille{ transition: transform .9s var(--rebond); }

  /* Arrivée sur la page. */
  .pend{ animation: balance 3.4s ease-in-out calc(var(--n, 0) * -260ms) 1 backwards; }
  .soleil{ animation: leve .9s var(--courbe) backwards; }
  .point{ animation: saute .45s var(--rebond) calc(var(--s) * 45ms + 120ms) backwards; }
  .aiguille{ animation: aiguille .9s var(--rebond) 150ms backwards; }
  .cube{ animation: tombe .55s cubic-bezier(.3, 1.3, .5, 1) calc(var(--s) * 95ms + 60ms) backwards; }
  @keyframes balance{ 0%{ transform: rotate(5deg); } 25%{ transform: rotate(-4deg); } 50%{ transform: rotate(2.4deg); } 75%{ transform: rotate(-1.1deg); } 100%{ transform: rotate(0); } }
  @keyframes leve{ from{ transform: translateY(60px); } }
  @keyframes aiguille{ from{ transform: rotate(-90deg); } }
  @keyframes tombe{ from{ transform: translateY(-110px) rotate(-12deg); opacity: 0; } }
</style>
