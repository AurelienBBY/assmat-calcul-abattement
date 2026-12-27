<script lang="ts">
  import { tick, untrack } from "svelte";
  import { bilanRtt, totauxAbsences } from "../../core/absences.ts";
  import { reglerAnnee } from "../../core/annee.ts";
  import { dateDe } from "../../core/calendrier.ts";
  import { ModificationRefusee, reglagesAnnee, vivants } from "../../core/contexte.ts";
  import type { Annee } from "../../core/modele.ts";
  import type { DateIso } from "../../core/types.ts";
  import { Bouton, BoutonRond, ChampTexte, Segment, peutQuitter } from "../composants/index.ts";
  import type { Etat } from "../etat.svelte.ts";
  import { dateComplete } from "../formats.ts";
  import ChampDate from "../saisie/absences/ChampDate.svelte";
  import FenetreAjout from "../saisie/absences/FenetreAjout.svelte";
  import ListeAbsences from "../saisie/absences/ListeAbsences.svelte";
  import { MoisOuvert, PHRASES } from "../saisie/ouvert.svelte.ts";
  import ChampNombre from "./ChampNombre.svelte";
  import { jours } from "./nombre.ts";
  import { changerIdentite } from "./regler.ts";

  const { etat }: { etat: Etat } = $props();
  const d = $derived(etat.dossier), cetteAnnee = $derived(Number(etat.contexte.aujourdhui.slice(0, 4)));

  // --- RTT
  let choisie = $state<number | null>(null), faute = $state.raw<{ readonly champ: "du" | "au"; readonly texte: string } | null>(null);
  const annee = $derived(choisie ?? cetteAnnee), connues = $derived([cetteAnnee, ...vivants(d.annees).map((a) => a.annee), ...vivants(d.mois).map((m) => m.annee)]), min = $derived(Math.min(...connues)), max = $derived(Math.max(...connues) + 1);
  const reglages = $derived(reglagesAnnee(d.annees, annee, "")), rtt = $derived(reglages.rtt), bilan = $derived(bilanRtt(d.mois, etat.contexte, annee)), poses = $derived(totauxAbsences(d.mois, etat.contexte, annee).rtt);
  /** Rien n'a été réglé pour cette année : ce qui s'affiche vient d'une année d'avant. */
  const repris = $derived(rtt?.actif === true && !vivants(d.annees).some((a) => a.annee === annee && a.rtt !== null));
  function regler(r: Partial<NonNullable<Annee["rtt"]>>, champ: "du" | "au" = "du"): void {
    const ctx = etat.contexte, avant = reglagesAnnee(d.annees, annee, ctx.maintenant), base = avant.rtt ?? { actif: false, jours: null, du: dateDe(annee, 1, 1), au: dateDe(annee, 12, 31) };
    faute = null;
    try { etat.saisie.changerEnsemble({ annees: [reglerAnnee(avant, { rtt: { ...base, ...r } }, ctx.maintenant)] }, `RTT ${annee} : enregistré.`); } catch (e) {
      if (!(e instanceof ModificationRefusee)) throw e;
      faute = { champ, texte: `${PHRASES[e.code]} Rien n'a changé.` };
    }
  }
  const dater = (champ: "du" | "au", v: DateIso | null): void => { if (v) regler({ [champ]: v }, champ); else faute = { champ, texte: "Une date est nécessaire. Rien n'a changé." }; };
  let zone: HTMLElement | undefined = $state();
  async function aller(sens: 1 | -1, b: EventTarget | null): Promise<void> {
    if (!peutQuitter(zone)) return; // un nombre incompris passerait d'une année à l'autre
    choisie = annee + sens; faute = null; await tick();
    if (b instanceof HTMLButtonElement && b.disabled) zone?.querySelector<HTMLElement>(".annee button:not(:disabled)")?.focus();
  }

  // --- Absences : les fenêtres de la saisie, sur un mois à part pour ne pas changer celui qui est ouvert dans « Saisie ».
  const absences = untrack(() => { const o = new MoisOuvert(etat), t = etat.contexte.aujourdhui; o.annee = Number(t.slice(0, 4)); o.numero = Number(t.slice(5, 7)); return o; });
  let ajout = $state(false);
</script>

<div class="champs">
  <ChampTexte etiquette="Prénom" valeur={d.prenom} onchange={(v) => changerIdentite(etat, { prenom: v })} longueurMax={100} />
  <ChampTexte etiquette="Nom" valeur={d.nom} onchange={(v) => changerIdentite(etat, { nom: v })} longueurMax={100} />
  <ChampTexte etiquette="Employeur" exemple="Exemple : CCAS" valeur={d.employeur} onchange={(v) => changerIdentite(etat, { employeur: v })} longueurMax={100} />
</div>
<p class="petit doux">Ces informations apparaissent sur les documents imprimés. Chaque champ s'enregistre dès qu'il est rempli.</p>

<section class="bloc" aria-labelledby="titre-rtt" bind:this={zone}>
  <div class="tete">
    <h3 id="titre-rtt">Jours de RTT</h3>
    <div class="annee">
      <BoutonRond nom="RTT, année précédente" icone="precedent" disabled={annee <= min} onclick={(e) => { void aller(-1, e.currentTarget); }} />
      <b role="status" class="nombre">{annee}</b>
      <BoutonRond nom="RTT, année suivante" icone="suivant" disabled={annee >= max} onclick={(e) => { void aller(1, e.currentTarget); }} />
    </div>
  </div>
  {#if reglages.declaree}
    <p>{rtt?.actif ? `${rtt.jours === null ? "Nombre de jours non indiqué" : jours(rtt.jours)}, du ${dateComplete(rtt.du)} au ${dateComplete(rtt.au)}. ${jours(poses)} ${poses >= 2 ? "posés" : "posé"}.` : `Pas de RTT en ${annee}.`}</p>
    <p class="petit doux">L'année {annee} est déclarée : consultation seulement.</p>
  {:else}
    <Segment legende={`L'employeur accorde des RTT en ${annee}`} legendeVisible valeur={rtt?.actif ? "oui" : "non"} options={[{ valeur: "non", texte: "Non" }, { valeur: "oui", texte: "Oui" }]} onchange={(v) => regler({ actif: v === "oui" })} />
    {#if rtt?.actif}
      {#if repris}<p class="petit doux">Repris de l'année précédente. À modifier si {annee} est différente.</p>{/if}
      <div class="champs">
        <ChampNombre etiquette="Nombre de jours dans l'année" valeur={rtt.jours} max={60} onchange={(n) => regler({ jours: n })} />
        <ChampDate etiquette="Utilisables du" valeur={rtt.du} repere={dateDe(annee, 1, 1)} onchange={(v) => dater("du", v)} erreur={faute?.champ === "du" ? faute.texte : undefined} />
        <ChampDate etiquette="Au" valeur={rtt.au} repere={dateDe(annee, 12, 31)} onchange={(v) => dater("au", v)} erreur={faute?.champ === "au" ? faute.texte : undefined} />
      </div>
      {#if bilan}<p class={{ alerte: (bilan.restants ?? 0) < 0 }}>{jours(bilan.poses)} {bilan.poses >= 2 ? "posés" : "posé"}{bilan.restants === null ? "." : bilan.restants < 0 ? `, ${jours(-bilan.restants)} de trop.` : `, ${jours(bilan.restants)} ${bilan.restants >= 2 ? "restants" : "restant"}.`}</p>{/if}
    {:else if poses}<p class="alerte">{jours(poses)} de RTT {poses >= 2 ? "sont notés" : "est noté"} en {annee}. {poses >= 2 ? "Ils restent" : "Il reste"} dans la saisie.</p>{/if}
  {/if}
</section>

<section class="bloc" aria-labelledby="titre-absences" data-partie="absences">
  <div class="tete">
    <h3 id="titre-absences" tabindex="-1">Congés et absences</h3>
    <Bouton icone="plus" onclick={() => { ajout = true; }}>Ajouter une absence</Bouton>
  </div>
  <p class="petit doux">Congés, arrêt maladie, formation ou RTT : aucun accueil ces jours-là. Une absence prévue à l'avance est reprise quand le mois est rempli.</p>
  <ListeAbsences ouvert={absences} />
</section>
<FenetreAjout ouvert={absences} ouverte={ajout} onfermer={() => { ajout = false; }} />

<style>
  .champs{ display: grid; grid-template-columns: repeat(auto-fit, minmax(min(14rem, 100%), 1fr)); gap: 1rem; align-items: start; }
  .bloc{ display: grid; grid-template-columns: minmax(0, 1fr); gap: .7rem; padding-top: 1rem; border-top: 1px solid var(--trait); }
  .tete{ display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .4rem 1rem; }
  .annee{ display: flex; align-items: center; gap: .8rem; }
  .annee b{ font-family: var(--police-titre); font-size: var(--t-carte); }
  h3:focus:not(:focus-visible){ outline: none; }
  .alerte{ color: var(--alerte); font-weight: 700; }
</style>
