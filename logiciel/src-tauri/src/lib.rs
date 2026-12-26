//! Côté ordinateur du logiciel : ouverture de la fenêtre et accès aux données. Aucun calcul ici.

pub mod base;
mod commandes;

use std::path::PathBuf;

use commandes::Etat;
use tauri::{Builder, Context, Manager, RunEvent, Runtime};

/// Relie les commandes à la fenêtre. `dossier` : emplacement des données, à la place de celui du système (essais).
#[doc(hidden)]
pub fn brancher<R: Runtime>(logiciel: Builder<R>, dossier: Option<PathBuf>) -> Builder<R> {
    logiciel
        .manage(Etat::default())
        .invoke_handler(tauri::generate_handler![
            commandes::lire_dossier,
            commandes::repartir_de_zero,
            commandes::ecrire_identite,
            commandes::ecrire_reglages,
            commandes::ecrire_smic_ajoutes,
            commandes::ecrire_ensemble,
            commandes::remplacer_dossier,
            commandes::ecrire_photo,
            commandes::lire_photo,
            commandes::supprimer_photo,
            commandes::lister_photos,
        ])
        .setup(move |app| {
            // Une erreur ici ne doit pas empêcher la fenêtre de s'ouvrir : c'est elle qui l'affichera.
            app.state::<Etat>().placer(dossier.or_else(|| app.path().app_data_dir().ok()));
            Ok(())
        })
}

#[doc(hidden)]
pub fn contexte<R: Runtime>() -> Context<R> {
    tauri::generate_context!()
}

/// Démarre le logiciel.
pub fn run() {
    brancher(tauri::Builder::default(), None)
        .build(contexte())
        .expect("impossible d'ouvrir la fenêtre")
        .run(|app, evenement| {
            if let RunEvent::Exit = evenement {
                if let Some(etat) = app.try_state::<Etat>() {
                    etat.fermer();
                }
            }
        });
}
