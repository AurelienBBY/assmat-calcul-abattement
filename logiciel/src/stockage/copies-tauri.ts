import { listen } from "@tauri-apps/api/event";
import type { CopieFaite, CopieOuverte, Copies } from "./copies.ts";
import { demander, demanderAPart } from "./tauri.ts";

/** Copies faites et relues par src-tauri/src/copies.rs. */
export function copiesTauri(): Copies {
  return {
    faire: () => demanderAPart<CopieFaite | null>("copie_faire"),
    derniere: () => demanderAPart<CopieFaite | null>("copie_derniere"),
    choisir: () => demanderAPart<CopieOuverte | null>("copie_choisir"),
    demandee: () => demanderAPart<CopieOuverte | null>("copie_demandee"),
    surDemande: (f) => { const ecoute = listen("copie-demandee", () => { f(); }); return () => { void ecoute.then((arreter) => { arreter(); }); }; },
    restaurer: (ref) => demander("copie_restaurer", { reference: ref }),
    annulerRestauration: () => demander<boolean>("copie_annuler_restauration")
  };
}
