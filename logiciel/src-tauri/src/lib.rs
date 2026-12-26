//! Côté ordinateur du logiciel : ouverture de la fenêtre et accès aux données. Aucun calcul ici.

/// Démarre le logiciel.
pub fn run() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("impossible d'ouvrir la fenêtre");
}
