/// Seules commandes que la fenêtre peut demander ; chacune est aussi autorisée dans capabilities/.
const COMMANDES: &[&str] = &[
    "lire_dossier",
    "repartir_de_zero",
    "ecrire_identite",
    "ecrire_reglages",
    "ecrire_employeur",
    "ecrire_modules",
    "ecrire_donnee_module",
    "ecrire_smic_ajoutes",
    "ecrire_ensemble",
    "remplacer_dossier",
    "ecrire_photo",
    "lire_photo",
    "supprimer_photo",
    "lister_photos",
    "lire_base_reprise",
    "enregistrer_reprise",
    "copie_faire",
    "copie_derniere",
    "copie_choisir",
    "copie_demandee",
    "copie_restaurer",
    "copie_annuler_restauration",
    "tout_effacer",
    "lire_photos_reprises",
    "copie_etats",
    "copie_remettre_etat",
    "copie_oublier_etat",
];

fn main() {
    let manifeste = tauri_build::AppManifest::new().commands(COMMANDES);
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(manifeste))
        .expect("préparation du logiciel impossible");
}
