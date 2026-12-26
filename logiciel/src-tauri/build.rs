/// Seules commandes que la fenêtre peut demander ; chacune est aussi autorisée dans capabilities/.
const COMMANDES: &[&str] = &[
    "lire_dossier",
    "repartir_de_zero",
    "ecrire_identite",
    "ecrire_reglages",
    "ecrire_smic_ajoutes",
    "ecrire_ensemble",
    "remplacer_dossier",
    "ecrire_photo",
    "lire_photo",
    "supprimer_photo",
    "lister_photos",
];

fn main() {
    let manifeste = tauri_build::AppManifest::new().commands(COMMANDES);
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(manifeste))
        .expect("préparation du logiciel impossible");

    // Sous Windows, un programme d'essai lié à Tauri ne démarre pas sans ce manifeste
    // (Tauri ne l'ajoute qu'au logiciel lui-même).
    let cible = |cle: &str| std::env::var(cle).unwrap_or_default();
    if cible("CARGO_CFG_TARGET_OS") == "windows" && cible("CARGO_CFG_TARGET_ENV") == "msvc" {
        println!("cargo:rustc-link-arg-tests=/MANIFEST:EMBED");
        println!("cargo:rustc-link-arg-tests=/MANIFESTDEPENDENCY:type='win32' name='Microsoft.Windows.Common-Controls' version='6.0.0.0' processorArchitecture='*' publicKeyToken='6595b64144ccf1df' language='*'");
    }
}
