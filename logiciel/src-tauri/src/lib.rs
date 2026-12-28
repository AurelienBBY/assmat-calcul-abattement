//! Côté ordinateur du logiciel : ouverture de la fenêtre et accès aux données. Aucun calcul ici.

pub mod base;
mod commandes;
mod copies;

use std::path::PathBuf;

/// Joués par les essais.
#[doc(hidden)]
pub use copies::{demander, reprendre_navigation};

use commandes::Etat;
use copies::Copies;
use tauri::{Builder, Context, Manager, RunEvent, Runtime};

/// Relie les commandes à la fenêtre. `dossier` : emplacement des données, à la place de celui du système (essais).
#[doc(hidden)]
pub fn brancher<R: Runtime>(logiciel: Builder<R>, dossier: Option<PathBuf>) -> Builder<R> {
    logiciel
        .manage(Etat::default())
        .manage(Copies::default())
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            commandes::lire_dossier,
            commandes::repartir_de_zero,
            commandes::ecrire_identite,
            commandes::ecrire_reglages,
            commandes::ecrire_employeur,
            commandes::ecrire_modules,
            commandes::ecrire_donnee_module,
            commandes::ecrire_smic_ajoutes,
            commandes::ecrire_ensemble,
            commandes::remplacer_dossier,
            commandes::ecrire_photo,
            commandes::lire_photo,
            commandes::supprimer_photo,
            commandes::lister_photos,
            commandes::lire_base_reprise,
            commandes::enregistrer_reprise,
            copies::copie_faire,
            copies::copie_derniere,
            copies::copie_choisir,
            copies::copie_demandee,
            copies::copie_restaurer,
            copies::copie_annuler_restauration,
            copies::tout_effacer,
            commandes::lire_photos_reprises,
            copies::copie_etats,
            copies::copie_remettre_etat,
            copies::copie_oublier_etat,
        ])
        .setup(move |app| {
            // Une erreur ici ne doit pas empêcher la fenêtre de s'ouvrir : c'est elle qui l'affichera.
            let etat = app.state::<Etat>();
            etat.placer(dossier.or_else(|| app.path().app_data_dir().ok()));
            copies::vider(&etat);
            Ok(())
        })
}

#[doc(hidden)]
pub fn contexte<R: Runtime>() -> Context<R> {
    tauri::generate_context!()
}

/// Démarre le logiciel.
pub fn run() {
    // L'instance unique passe en premier : un second logiciel s'arrête avant d'avoir touché à quoi que ce soit.
    let logiciel = tauri::Builder::default().plugin(tauri_plugin_single_instance::init(
        |app, arguments, lieu| copies::autre_ouverture(app, &arguments, lieu.as_ref()),
    ));
    brancher(logiciel, None)
        .build(contexte())
        .expect("impossible d'ouvrir la fenêtre")
        .run(|app, evenement| match evenement {
            RunEvent::Ready => {
                copies::reprendre_navigation(app);
                copies::ouverture_au_demarrage(app);
            }
            // Sur Mac, un double-clic arrive ici, que le logiciel soit déjà ouvert ou non.
            #[cfg(target_os = "macos")]
            RunEvent::Opened { urls } => {
                if let Some(fichier) = urls.iter().find_map(|u| u.to_file_path().ok()) {
                    copies::demander(app, fichier);
                }
            }
            RunEvent::Exit => {
                if let Some(etat) = app.try_state::<Etat>() {
                    etat.fermer();
                    copies::vider(&etat);
                }
            }
            _ => {}
        });
}
