<script lang="ts">
  /** Noter une réunion, à n'importe quelle date. */
  import { tick } from "svelte";
  import { anneeDe, bornesMois, moisDe } from "../../core/calendrier.ts";
  import { defautDe } from "../../core/controles.ts";
  import { jourDu, moisVide, verrou, vivants } from "../../core/contexte.ts";
  import { presencesHabituelles } from "../../core/horaires.ts";
  import { preremplir } from "../../core/mois.ts";
  import type { DateIso, Minutes } from "../../core/types.ts";
  import { Bouton, ChampHeure, Fenetre, peutQuitter } from "../../ui/composants/index.ts";
  import { dateLongue, heure, majuscule, moisAnnee } from "../../ui/formats.ts";
  import ChampDate from "../../ui/saisie/absences/ChampDate.svelte";
  import type { MoisOuvert } from "../../ui/saisie/ouvert.svelte.ts";
  import { ajouterReunion } from "./reunions.ts";

  const { ouvert }: { ouvert: MoisOuvert } = $props();
  let ouverte = $state(false), zone: HTMLElement | undefined = $state();
  let date = $state.raw<DateIso | null>(null), debut = $state.raw<Minutes | null>(null), fin = $state.raw<Minutes | null>(null), faute = $state.raw<{ readonly champ: "date" | "fin"; readonly texte: string } | null>(null);
  const premier = $derived(bornesMois(ouvert.annee, ouvert.numero).premier);
  function ouvrir(): void {
    if (!peutQuitter()) return;
    date = ouvert.etat.modules.vue?.montre === "jour" ? ouvert.jour : null; debut = fin = null; faute = null; ouverte = true;
  }
  async function refuser(champ: "date" | "fin", texte: string): Promise<void> {
    faute = null; await tick(); // la même phrase deux fois de suite doit être relue à voix haute
    faute = { champ, texte }; await tick(); zone?.querySelector<HTMLElement>(`[data-champ="${champ}"] input`)?.focus();
  }
  function enregistrer(e: MouseEvent): void {
    if (e.detail > 1) return;
    if (!date) { void refuser("date", "Indiquer la date."); return; }
    if (debut === null || fin === null) { void refuser("fin", "Indiquer l'heure de début et l'heure de fin."); return; }
    if (defautDe({ arrivee: debut, depart: fin })) { void refuser("fin", "L'heure de fin doit être après l'heure de début."); return; }
    // La date peut être dans un autre mois que celui affiché.
    const d = date, ctx = ouvert.ctx, connu = vivants(ouvert.etat.dossier.mois).find((m) => m.annee === anneeDe(d) && m.mois === moisDe(d)) ?? moisVide(anneeDe(d), moisDe(d), ctx.maintenant), v = verrou(connu, ctx.annees);
    if (v) { void refuser("date", v === "annee-declaree" ? `L'année ${connu.annee} est déclarée. La rouvrir d'abord dans « Années ».` : `${majuscule(moisAnnee(connu.annee, connu.mois))} est clôturé. Le rouvrir d'abord.`); return; }
    const m = preremplir(connu, ctx), j = jourDu(m, d);
    if (j?.sansAccueil) { void refuser("date", "L'assistante maternelle est notée absente ce jour-là. Retirer d'abord cette absence."); return; }
    if (!j && presencesHabituelles(d, ctx.enfants).length) { void refuser("date", "Les présences de ce jour ne sont pas encore saisies. Les compléter d'abord."); return; }
    ouverte = false;
    ouvert.changerEnsemble({ mois: [ajouterReunion(m, ctx, d, { arrivee: debut, depart: fin })] }, `Réunion ajoutée le ${dateLongue(d)}, ${heure(debut)}–${heure(fin)}.`);
    if (d.startsWith(ouvert.cle)) ouvert.jour = d;
  }
</script>

{#if !ouvert.verrou}<Bouton icone="plus" aria-haspopup="dialog" aria-label="Noter une réunion" onclick={ouvrir}>Réunion</Bouton>{/if}
<Fenetre {ouverte} titre="Réunion" onfermer={() => { ouverte = false; }}>
  <!-- L'erreur s'efface dès la frappe, jamais en quittant le champ : la fenêtre bougerait sous la souris. -->
  <div class="zone" bind:this={zone} oninput={() => { faute = null; }}>
    <div data-champ="date"><ChampDate etiquette="Jour" valeur={date} onchange={(d) => { date = d; faute = null; }} repere={premier} erreur={faute?.champ === "date" ? faute.texte : undefined} /></div>
    <div class="heures">
      <ChampHeure etiquette="Début" valeur={debut} onchange={(v) => { debut = v; faute = null; }} />
      <div data-champ="fin"><ChampHeure etiquette="Fin" valeur={fin} onchange={(v) => { fin = v; faute = null; }} /></div>
    </div>
    <p class="alerte" role="alert">{faute?.champ === "fin" ? faute.texte : ""}</p>
    <p class="petit doux">Une réunion ne change ni les présences ni l'abattement.</p>
  </div>
  {#snippet pied()}
    <Bouton onclick={() => { ouverte = false; }}>Annuler</Bouton>
    <Bouton genre="principal" onclick={enregistrer}>Enregistrer</Bouton>
  {/snippet}
</Fenetre>

<style>
  .zone{ display: grid; grid-template-columns: minmax(0, 1fr); gap: .9rem; }
  .heures{ display: flex; flex-wrap: wrap; gap: .6rem 1.4rem; }
  .alerte{ color: var(--alerte); font-weight: 700; }
</style>
