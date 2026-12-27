<script lang="ts">
  /** Copie de sauvegarde : la faire, l'ouvrir, revenir en arrière. S'affiche aussi depuis l'écran d'arrêt, sans données lues. */
  import { tick, untrack } from "svelte";
  import type { CopieFaite, CopieOuverte, ResumeCopie } from "../../stockage/copies.ts";
  import { vivants } from "../../core/contexte.ts";
  import { Bouton, Fenetre, Icone } from "../composants/index.ts";
  import type { Etat } from "../etat.svelte.ts";
  import { pluriel } from "../formats.ts";
  import { demande } from "./demande.svelte.ts";
  import { moment, phraseErreur, toutEcrire } from "./outils.ts";
  const { etat, ouverte, onfermer }: { etat: Etat; ouverte: boolean; onfermer: () => void } = $props();

  type Travail = "copie" | "choix" | "restauration" | "retour";
  let travail = $state<Travail | null>(null);
  let derniere = $state.raw<CopieFaite | null>(null);
  let choisie = $state.raw<CopieOuverte | null>(null);
  let faite = $state.raw<CopieFaite | null>(null);
  let restauree = $state<"copie" | "avant" | null>(null);
  let erreur = $state("");

  const arret = $derived(etat.phase === "bloque"), copies = $derived(etat.copies);
  const controle = $derived(travail === "choix" || demande.controle);
  const occupee = $derived(travail !== null || demande.controle);
  /** Tant que les données changent de place, la fenêtre reste : son résultat doit être vu. */
  const retenue = $derived(travail === "restauration" || travail === "retour");

  const effacer = (): void => { choisie = null; faite = null; restauree = null; erreur = ""; demande.oublier(); };
  $effect(() => {
    if (!ouverte) return;
    untrack(() => { copies?.derniere().then((d) => { derniere = d; }, () => { derniere = null; }); });
    return () => {
      untrack(effacer);
      // Après un remplacement, la page a été refaite : le bouton d'où l'on venait n'existe plus.
      void tick().then(() => { if (document.activeElement === document.body || !document.activeElement) document.querySelector<HTMLElement>("main h1")?.focus({ preventScroll: true }); });
    };
  });
  // Double-clic sur une copie : elle prend la place de ce qui était montré.
  $effect(() => { const c = demande.copie, e = demande.erreur; if (c || e) untrack(() => { effacer(); choisie = c; erreur = e; }); });

  const fermer = (): void => { if (!retenue) onfermer(); };
  /** Fenêtre fermée pendant une copie : le résultat est dit quand même, en bas de l'écran. */
  async function faire(): Promise<void> {
    if (!copies || occupee) return;
    effacer(); travail = "copie";
    try {
      await toutEcrire(etat);
      const f = await copies.faire();
      if (f) { derniere = f; if (ouverte) faite = f; else etat.message = { texte: `Copie faite et vérifiée : ${f.nomFichier}` }; }
    } catch (e) { if (ouverte) erreur = phraseErreur(e); else etat.message = { texte: phraseErreur(e), genre: "erreur" }; }
    finally { travail = null; }
  }
  async function choisir(): Promise<void> {
    if (!copies || occupee) return;
    effacer(); travail = "choix";
    try { const c = await copies.choisir(); if (ouverte) choisie = c; } catch (e) { if (ouverte) erreur = phraseErreur(e); }
    finally { travail = null; }
  }
  /** Quoi qu'il arrive, l'écran est relu : il montre ce qui est vraiment sur l'ordinateur. */
  async function changer(t: Travail, action: () => Promise<boolean>, resultat: "copie" | "avant"): Promise<void> {
    if (occupee) return;
    erreur = ""; travail = t;
    try {
      await toutEcrire(etat);
      if (await action()) { effacer(); restauree = resultat; } else erreur = "Les données d'avant ne sont plus disponibles.";
    } catch (e) { erreur = phraseErreur(e); }
    etat.message = null; // un « Annuler » d'avant ne s'applique plus
    etat.saisie.oublier();
    await etat.ouvrir();
    if (etat.page === "saisie" && etat.phase === "pret") etat.saisie.ouvrirParDefaut();
    travail = null;
  }
  const restaurer = (c: CopieOuverte): Promise<void> => changer("restauration", async () => { await copies?.restaurer(c.ref); return true; }, "copie");
  const revenir = (): Promise<void> => changer("retour", async () => (await copies?.annulerRestauration()) ?? false, restauree === "copie" ? "avant" : "copie");

  const annees = (l: readonly number[]): string => (l.length > 2 ? `${l[0]} à ${l.at(-1)}` : l.join(" et ")) || "aucune année";
  const lignes = (r: Omit<ResumeCopie, "faiteLe">): string[] => [`${r.prenom} ${r.nom}`.trim() || "Sans nom", annees(r.annees), pluriel(r.enfants, "enfant"), pluriel(r.moisClotures, "mois clôturé", "mois clôturés"), pluriel(r.photos, "photo")];
  const ici = $derived.by(() => {
    const d = etat.dossier, mois = vivants(d.mois);
    return { prenom: d.prenom, nom: d.nom, annees: [...new Set(mois.map((m) => m.annee))].sort((a, b) => a - b), moisClotures: mois.filter((m) => m.cloture).length, enfants: vivants(d.enfants).length, photos: etat.photos.length };
  });
  /** Quelque chose a été saisi ici après cette copie : le dire avant de le remplacer. */
  const plusRecent = $derived(choisie !== null && !arret && [...etat.dossier.mois, ...etat.dossier.enfants, ...etat.dossier.annees, ...etat.photos].some((x) => Date.parse(x.modifieLe) > Date.parse(choisie?.resume.faiteLe ?? "")));
</script>

{#snippet pied()}
  {#if choisie}
    {const c = $derived(choisie)}
    <Bouton disabled={occupee} onclick={effacer}>Annuler</Bouton>
    <Bouton genre="principal" disabled={occupee} onclick={() => { void restaurer(c); }}>{arret || etat.vide ? "Ouvrir cette copie" : "Remplacer par cette copie"}</Bouton>
  {/if}
{/snippet}

<Fenetre {ouverte} pied={choisie ? pied : undefined} titre={choisie ? "Ouvrir cette copie ?" : arret ? "Ouvrir une copie" : "Sauvegarde"} onfermer={fermer} onretour={choisie && !occupee ? effacer : undefined}>
  {#if choisie}
    {const c = $derived(choisie)}
    <p><b class="nom">{c.nomFichier}</b><br /><span class="doux">Copie du {moment(c.resume.faiteLe)}</span></p>
    <div class="cote">
      <section aria-label="Dans la copie"><h3>Dans la copie</h3><ul>{#each lignes(c.resume) as l, i (i)}<li>{l}</li>{/each}</ul></section>
      <section aria-label="Remplacé sur cet ordinateur"><h3>Remplacé ici</h3>
        {#if arret}<p>Les données illisibles. Elles seront gardées de côté.</p>
        {:else if etat.vide}<p>Rien : aucune saisie pour l'instant.</p>
        {:else}<ul>{#each lignes(ici) as l, i (i)}<li>{l}</li>{/each}</ul>{/if}
      </section>
    </div>
    {#if plusRecent}<p class="alerte">Des saisies faites ici après cette copie seront remplacées.</p>{/if}
    {#if !arret && !etat.vide}<p>Un bouton permettra ensuite de revenir aux données d'avant.</p>{/if}
  {:else}
    <div class="disquette"><Icone nom="disquette" taille="5rem" /></div>
    <div class="etat" role="status">
      {#if travail === "copie"}<p>Copie en cours…</p>
      {:else if controle}<p>Contrôle du fichier…</p>
      {:else if retenue}<p>Remplacement des données…</p>
      {:else if restauree}<p><b>{restauree === "copie" ? "La copie est ouverte." : "Les données d'avant sont remises."}</b></p>
      {:else if !arret}
        <p><b>Tout est enregistré sur cet ordinateur.</b></p>
        {#if faite}<p class="ok"><Icone nom="valide" /> Copie faite et vérifiée.</p>{/if}
        {#if derniere}<p class="doux">Dernière copie : {moment(derniere.le)}<br /><span class="nom">{derniere.nomFichier}</span></p>
        {:else}<p class="doux">Aucune copie pour l'instant.</p>{/if}
      {:else}<p>Choisir la dernière copie faite.</p>{/if}
    </div>
  {/if}
  <p class="alerte" role="alert">{erreur}</p>
  {#if choisie && retenue}<p role="status">Remplacement des données…</p>{/if}
  {#if !choisie && copies}
    <div class="choix">
      {#if restauree}
        <Bouton disabled={occupee} onclick={() => { void revenir(); }}>{restauree === "copie" ? "Revenir aux données d'avant" : "Remettre la copie"}</Bouton>
        <Bouton genre="principal" disabled={occupee} onclick={fermer}>Terminer</Bouton>
      {:else}
        {#if !arret}<Bouton genre="principal" disabled={occupee} onclick={() => { void faire(); }}>Faire une copie</Bouton>{/if}
        <Bouton genre={arret ? "principal" : "simple"} disabled={occupee} onclick={() => { void choisir(); }}>Ouvrir une copie</Bouton>
      {/if}
    </div>
  {/if}
</Fenetre>

<style>
  .disquette { display: grid; justify-items: center; padding-top: .4rem; }
  .etat { display: grid; gap: .35rem; min-height: 4.6rem; align-content: start; text-align: center; }
  .ok { display: flex; align-items: center; justify-content: center; gap: .35rem; color: var(--ok); font-weight: 700; }
  .nom { overflow-wrap: anywhere; }
  .choix { display: flex; flex-wrap: wrap; justify-content: center; gap: var(--e-2); }
  .cote { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr)); gap: var(--e-3); }
  .cote section { padding: .8rem 1rem; border-radius: var(--r-moyen); background: var(--surface-2); min-width: 0; }
  ul { list-style: none; margin: .3rem 0 0; padding: 0; }
  .alerte { color: var(--alerte); font-weight: 700; }
  .alerte:empty { display: none; }
  @media (forced-colors: active) { .cote section { border: 1px solid; } }
</style>
