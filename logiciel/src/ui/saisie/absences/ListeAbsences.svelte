<script lang="ts">
  /** Absences de l'assistante maternelle sur une année, relues dans les jours. Chaque retrait s'applique tout de suite et s'annule. */
  import { tick, untrack } from "svelte";
  import { absencesDeLAnnee, bilanRtt, retirerAbsences, totauxAbsences, type AbsenceRelue } from "../../../core/absences.ts";
  import { vivants } from "../../../core/contexte.ts";
  import type { MotifSansAccueil } from "../../../core/modele.ts";
  import type { DateIso, Id } from "../../../core/types.ts";
  import { Bouton, BoutonRond } from "../../composants/index.ts";
  import { dateLongue, pluriel } from "../../formats.ts";
  import type { MoisOuvert } from "../ouvert.svelte.ts";
  import { MOTIFS } from "../tableau/grille.ts";

  const { ouvert }: { ouvert: MoisOuvert } = $props();
  let annee = $state(untrack(() => ouvert.annee));
  const mois = $derived(ouvert.etat.dossier.mois), liste = $derived(absencesDeLAnnee(mois, ouvert.ctx, annee)), totaux = $derived(totauxAbsences(mois, ouvert.ctx, annee)), rtt = $derived(bilanRtt(mois, ouvert.ctx, annee));
  const cetteAnnee = $derived(Number(ouvert.ctx.aujourdhui.slice(0, 4)));
  const min = $derived(Math.min(ouvert.annee, cetteAnnee, ...vivants(mois).map((m) => m.annee))), max = $derived(Math.max(ouvert.annee, cetteAnnee, ...vivants(mois).map((m) => m.annee)) + 1);
  const resume = $derived((Object.keys(MOTIFS) as MotifSansAccueil[]).filter((m) => totaux[m]).map((m) => `${MOTIFS[m].nom} : ${pluriel(totaux[m], "jour")}`).join(" · "));
  const periode = (du: DateIso, au: DateIso): string => (du === au ? `Le ${dateLongue(du)}` : `Du ${dateLongue(du)} au ${dateLongue(au)}`);

  let zone: HTMLElement | undefined = $state();
  async function changerAnnee(sens: 1 | -1, b: EventTarget | null): Promise<void> {
    annee += sens; await tick();
    if (b instanceof HTMLButtonElement && b.disabled) zone?.querySelector<HTMLButtonElement>(".annee button:not(:disabled)")?.focus();
  }
  async function retirer(a: AbsenceRelue, rang: number): Promise<void> {
    const r = retirerAbsences(mois, ouvert.ctx, a.dates, () => crypto.randomUUID() as Id), n = a.dates.length - r.gardees.length;
    ouvert.changerEnsemble({ mois: r.mois, absences: r.absences }, `${MOTIFS[a.motif].nom} : ${pluriel(n, "jour")} ${n > 1 ? "retirés" : "retiré"}, horaires habituels rétablis.${r.gardees.length ? ` ${pluriel(r.gardees.length, "jour")} d'un mois clôturé ${r.gardees.length > 1 ? "restent" : "reste"} en absence.` : ""}`);
    await tick();
    const l = zone?.querySelectorAll<HTMLElement>("li button") ?? [];
    (l[Math.min(rang, l.length - 1)] ?? zone?.querySelector<HTMLElement>(".annee button:not(:disabled)"))?.focus();
  }
</script>

<div class="zone" bind:this={zone}>
  <div class="annee">
    <BoutonRond nom="Année précédente" icone="precedent" disabled={annee <= min} onclick={(e) => { void changerAnnee(-1, e.currentTarget); }} />
    <b role="status" class="nombre">{annee}</b>
    <BoutonRond nom="Année suivante" icone="suivant" disabled={annee >= max} onclick={(e) => { void changerAnnee(1, e.currentTarget); }} />
  </div>
  {#if resume}<p>{resume}</p>{:else}<p class="doux">Aucune absence notée en {annee}.</p>{/if}
  {#if rtt}<p class="petit doux">RTT {annee} : {rtt.droit.jours === null ? `${pluriel(rtt.poses, "jour")} ${rtt.poses > 1 ? "posés" : "posé"}, nombre de jours non réglé` : `${pluriel(rtt.poses, "jour")} ${rtt.poses > 1 ? "posés" : "posé"} sur ${rtt.droit.jours}`}.</p>{/if}
  {#if liste.length}
    <ul>
      {#each liste as a, n (a.du)}
        {const p = $derived(periode(a.du, a.au))}
        <li>
          <span><b>{MOTIFS[a.motif].nom}</b> ({MOTIFS[a.motif].code}), {pluriel(a.dates.length, "jour")}<br />{p}</span>
          {#if a.verrouillee}<span class="petit doux">Mois clôturé</span>{:else}<Bouton aria-label={`Retirer : ${MOTIFS[a.motif].nom}, ${p}`} onclick={() => { void retirer(a, n); }}>Retirer</Bouton>{/if}
        </li>
      {/each}
    </ul>
    <p class="petit doux">Retirer une absence remet les horaires habituels. Les jours d'un mois clôturé ne changent pas.</p>
  {/if}
</div>

<style>
  .zone{ display: grid; grid-template-columns: minmax(0, 1fr); gap: .7rem; }
  .annee{ display: flex; justify-content: center; align-items: center; gap: 1.3rem; }
  .annee b{ min-width: 5rem; text-align: center; font-family: var(--police-titre); font-weight: 800; font-size: 1.5rem; }
  ul{ list-style: none; margin: 0; padding: 0; display: grid; }
  li{ display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .3rem 1rem; padding: .55rem 0; border-top: 1px solid var(--trait); }
  li span{ min-width: 0; }
</style>
