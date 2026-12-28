<script lang="ts">
  import { tick, untrack } from "svelte";
  import { totauxAbsences } from "../../core/absences.ts";
  import { vivants } from "../../core/contexte.ts";
  import { bareme } from "../../core/smic.ts";
  import { Repliable, TitrePage } from "../composants/index.ts";
  import type { Etat, PartieParametres } from "../etat.svelte.ts";
  import { dateComplete, montant, pluriel } from "../formats.ts";
  import EnAttente from "../ouverture/EnAttente.svelte";
  import { Demande } from "../parametres/demande.svelte.ts";
  import FenetreEffet from "../parametres/FenetreEffet.svelte";
  import PartieEnfants from "../parametres/PartieEnfants.svelte";
  import Bibliotheque from "../bibliotheque/Bibliotheque.svelte";
  import VersBibliotheque from "../bibliotheque/VersBibliotheque.svelte";
  import PartieLogiciel from "../parametres/PartieLogiciel.svelte";
  import PartiePersonne from "../parametres/PartiePersonne.svelte";
  import PartieSmic from "../parametres/PartieSmic.svelte";
  const { etat }: { etat: Etat } = $props();
  const d = $derived(etat.dossier), aujourdhui = $derived(etat.contexte.aujourdhui), annee = $derived(Number(aujourdhui.slice(0, 4)));
  const demande = untrack(() => new Demande(etat));

  const hote = (p: PartieParametres | null): "personne" | "enfants" | "smic" | "logiciel" | null => (p === "absences" ? "personne" : p === "repas" ? "enfants" : p === "modules" ? null : p);
  const voulue = untrack(() => hote(etat.partieParametres));
  let ouvertes = $state({ personne: voulue === "personne", enfants: voulue === "enfants", smic: voulue === "smic", logiciel: voulue === "logiciel" }), zone: HTMLElement | undefined = $state();
  /** La bibliothèque prend toute la page ; « Paramètres », en haut, ramène ici. */
  let bibliotheque = $state(untrack(() => etat.partieParametres === "modules"));
  $effect(() => {
    const p = etat.partieParametres, h = hote(p); if (!p) return;
    if (!h) { untrack(() => { etat.partieParametres = null; if (!bibliotheque) void basculer(true); }); return; }
    bibliotheque = false;
    untrack(() => { ouvertes[h] = true; etat.partieParametres = null; void montrer(p); });
  });
  /** Après le changement de page, qui remonte en haut : la partie demandée est amenée sous l'en-tête, avec le clavier. */
  async function montrer(p: PartieParametres): Promise<void> {
    await tick(); await new Promise((r) => { requestAnimationFrame(r); });
    const bloc = zone?.querySelector<HTMLElement>(`[data-partie="${p}"]`) ?? zone?.querySelector<HTMLElement>(`[data-partie="${hote(p)}"]`); if (!bloc) return;
    // Hauteur réelle de l'en-tête et du bandeau de l'exemple : elle dépend de la taille du texte et de la largeur.
    bloc.style.setProperty("scroll-margin-top", `${[...document.querySelectorAll<HTMLElement>("header, .exemple")].reduce((t, e) => t + e.offsetHeight, 14)}px`);
    bloc.scrollIntoView({ block: "start" }); bloc.querySelector<HTMLElement>("summary, h3")?.focus({ preventScroll: true });
  }
  async function basculer(ouverte: boolean): Promise<void> {
    bibliotheque = ouverte; await tick(); window.scrollTo(0, 0);
    if (ouverte) document.querySelector<HTMLElement>("main h1")?.focus({ preventScroll: true }); else zone?.querySelector<HTMLElement>('[data-partie="modules"] button')?.focus();
  }
  // Le bouton pressé peut disparaître avec sa ligne (montant supprimé, enfant parti) : le clavier revient au titre de la partie.
  let dernier: { readonly el: Element; readonly partie: Element | null } | null = null;
  function suivre(e: FocusEvent): void { if (e.target instanceof Element && !e.target.closest("dialog")) dernier = { el: e.target, partie: e.target.closest(".contenu > [data-partie]") }; }
  $effect(() => {
    if (!zone) return;
    const garde = new MutationObserver(() => { if (dernier && !dernier.el.isConnected && document.activeElement === document.body && !document.querySelector("dialog[open]")) dernier.partie?.querySelector<HTMLElement>("summary")?.focus({ preventScroll: true }); });
    garde.observe(zone, { childList: true, subtree: true });
    return () => garde.disconnect();
  });

  const nom = $derived(`${d.prenom} ${d.nom}`.trim()), conges = $derived(totauxAbsences(d.mois, etat.contexte, annee).conges);
  const personne = $derived([nom, d.employeur, conges ? `congés ${annee} : ${pluriel(conges, "jour")}` : ""].filter(Boolean).join(" · ") || "Nom, employeur, congés et absences");
  const enfants = $derived.by(() => { const l = vivants(d.enfants), ici = l.filter((e) => e.dernierJour === null || e.dernierJour >= aujourdhui), partis = l.length - ici.length; return `${ici.map((e) => e.prenom).join(", ") || "Aucun enfant accueilli"}${partis ? ` · ${partis} ${partis > 1 ? "partis" : "parti"}` : ""}`; });
  const smic = $derived.by(() => { const x = bareme(d.smicAjoutes).filter((s) => s.du <= aujourdhui).at(-1); return x ? `${montant(x.montant)} de l'heure depuis le ${dateComplete(x.du)}` : ""; });
</script>

{#if bibliotheque}<Bibliotheque {etat} onretour={() => { void basculer(false); }} />
{:else}
<TitrePage page="parametres" titre="Paramètres" />
<div class="contenu" bind:this={zone} onfocusin={suivre}>
  <EnAttente {etat} />
  <div data-partie="personne"><Repliable titre="Assistante maternelle" resume={personne} bind:ouvert={ouvertes.personne}><div class="partie"><PartiePersonne {etat} {demande} /></div></Repliable></div>
  <div data-partie="enfants"><Repliable titre="Enfants accueillis" resume={enfants} bind:ouvert={ouvertes.enfants}><div class="partie"><PartieEnfants {etat} {demande} /></div></Repliable></div>
  <div data-partie="smic"><Repliable titre="SMIC" resume={smic} bind:ouvert={ouvertes.smic}><div class="partie"><PartieSmic {etat} {demande} /></div></Repliable></div>
  <div data-partie="modules"><VersBibliotheque {etat} onouvrir={() => { void basculer(true); }} /></div>
  <div data-partie="logiciel"><Repliable titre="Logiciel" resume="Affichage, sauvegarde, version, données" bind:ouvert={ouvertes.logiciel}><div class="partie"><PartieLogiciel {etat} /></div></Repliable></div>
</div>
{/if}
<FenetreEffet {demande} />

<style>
  /* Place pour l'anneau du clavier du titre. */
  .partie{ display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--e-4); padding-top: .6rem; }
  [data-partie]{ min-width: 0; }
</style>
