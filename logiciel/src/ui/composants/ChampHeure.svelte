<script lang="ts">
  import type { Minutes } from "../../core/types.ts";
  import { heure, lireHeureSaisie } from "../formats.ts";
  import Champ, { type ProprietesChamp } from "./Champ.svelte";
  import Icone from "./Icone.svelte";
  import { creerSaisie } from "./saisie.svelte.ts";

  interface Props extends ProprietesChamp {
    valeur: Minutes | null;
    /** Seulement pour un texte compris ; null si le champ est vidé. */
    onchange: (valeur: Minutes | null) => void;
    onincompris?: ((texte: string) => void) | undefined;
    /** Heure proposée par le premier appui sur − ou + quand le champ est vide. */
    habituelle?: Minutes | null;
    /** Champ vide signalé comme manquant (« ? » et bord coloré). */
    attendue?: boolean;
    /** Minutes ajoutées par les boutons. */
    pas?: number;
  }
  let { valeur, onchange, onincompris, habituelle = null, attendue = false, pas = 15, desactive = false, erreur, ...champ }: Props = $props();
  const s = creerSaisie<Minutes>(() => ({ valeur: () => valeur, lire: lireHeureSaisie, ecrire: heure, onchange, onincompris }));
  let entree: HTMLInputElement | undefined = $state();
  $effect(() => { void valeur; s.suivre(document.activeElement === entree && s.enCours); });

  const FIN = 1439;
  /** Va au multiple suivant de `n` : 8h32 → 8h35 avec 5, 8h45 avec 15. Ne dépasse jamais la journée. */
  function avancer(sens: 1 | -1, n: number): void {
    if (!s.valider()) { entree?.focus(); return; } // texte incompris : il reste, avec son erreur
    if (valeur === null) { onchange(habituelle ?? (720 as Minutes)); return; }
    const v = (sens > 0 ? Math.floor(valeur / n) + 1 : Math.ceil(valeur / n) - 1) * n;
    if (v >= 0 && v <= FIN) onchange(v as Minutes);
  }
  function clavier(e: KeyboardEvent & { currentTarget: HTMLInputElement }): void {
    if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); avancer(e.key === "ArrowUp" ? 1 : -1, e.shiftKey ? 1 : 5); }
    else s.clavier(e);
  }
  // Un champ vide n'est qu'un champ de texte : un compteur sans valeur serait lu « 0 ».
  const compteur = $derived.by(() => {
    if (valeur === null) return {};
    const h = Math.floor(valeur / 60), vocal = `${h} ${h > 1 ? "heures" : "heure"} ${valeur % 60 || ""}`.trim();
    return { role: "spinbutton", "aria-valuemin": 0, "aria-valuemax": FIN, "aria-valuenow": valeur, "aria-valuetext": s.enCours ? s.texte : vocal } as const;
  });
</script>

<Champ {...champ} centre erreur={s.signale ? "Heure non comprise. Exemple : 8h30." : erreur} onretablir={s.signale ? () => { s.annuler(); entree?.focus(); } : undefined}>
  {#snippet children(lien)}
    <div class={["cadre", { faux: lien["aria-invalid"] || (attendue && valeur === null && !s.enCours), desactive }]}>
      <button type="button" tabindex="-1" aria-label={`${champ.etiquette} : ${pas} minutes plus tôt`} disabled={desactive} onclick={() => avancer(-1, pas)}><Icone nom="moins" /></button>
      <input {...lien} data-incompris={s.incompris || undefined} bind:this={entree} type="text" {...compteur}
        autocomplete="off" class="nombre" placeholder={attendue ? "?" : undefined} disabled={desactive} value={s.texte}
        onfocus={(e) => e.currentTarget.select()} oninput={(e) => s.frapper(e.currentTarget.value)} onblur={() => s.valider()} onkeydown={clavier} />
      <button type="button" tabindex="-1" aria-label={`${champ.etiquette} : ${pas} minutes plus tard`} disabled={desactive} onclick={() => avancer(1, pas)}><Icone nom="plus" /></button>
    </div>
  {/snippet}
</Champ>

<style>
  .cadre{ display: flex; width: max-content; margin-inline: auto; border: 2px solid var(--trait-champ); border-radius: var(--r-petit); background: var(--papier); }
  .cadre:focus-within{ outline: 3px solid var(--foyer); outline-offset: 2px; }
  .faux{ border-color: var(--alerte); }
  .desactive{ opacity: .55; }
  button{ flex: none; width: var(--cible); min-height: calc(var(--cible) + 2px); padding: 0; border: 0; background: var(--surface-2); display: grid; place-items: center; }
  button:first-child{ border-radius: calc(var(--r-petit) - 2px) 0 0 calc(var(--r-petit) - 2px); }
  button:last-child{ border-radius: 0 calc(var(--r-petit) - 2px) calc(var(--r-petit) - 2px) 0; }
  button:hover:enabled{ background: var(--survol); }
  input{ width: 4.2rem; min-width: 0; padding: 0 .1rem; border: 0; background: transparent; text-align: center; font-size: 1.06rem; font-weight: 800; }
  input:focus-visible{ outline: none; box-shadow: none; }
  input::placeholder{ color: var(--alerte); font-size: 1.4rem; opacity: 1; }
</style>
