use std::fs::{self, File};
use std::io::Write;
use std::path::Path;

const JOURNAL: &str = "journal-technique.txt";
const ANCIEN: &str = "journal-technique-ancien.txt";
const TAILLE_MAX: u64 = 64 * 1024;

/// Ajoute une ligne au journal des erreurs. Il reste sur l'ordinateur et ne contient rien de ce qui est
/// saisi. S'il ne peut pas être écrit (disque plein, dossier protégé), l'erreur d'origine suffit.
pub fn noter(dossier: &Path, ligne: &str) {
    let _ = ajouter(dossier, ligne);
}

fn ajouter(dossier: &Path, ligne: &str) -> std::io::Result<()> {
    let chemin = dossier.join(JOURNAL);
    if fs::metadata(&chemin).is_ok_and(|m| m.len() > TAILLE_MAX) {
        fs::rename(&chemin, dossier.join(ANCIEN))?;
    }
    // La date vient de SQLite : la bibliothèque standard ne sait pas l'écrire.
    let date: String = rusqlite::Connection::open_in_memory()
        .and_then(|cx| cx.query_row("SELECT datetime('now')", [], |l| l.get(0)))
        .unwrap_or_default();
    let texte: String = ligne
        .chars()
        .take(500)
        .map(|c| if c.is_control() { ' ' } else { c })
        .collect();
    let mut f = File::options().create(true).append(true).open(chemin)?;
    writeln!(
        f,
        "{date} UTC, version {}, {} : {texte}",
        env!("CARGO_PKG_VERSION"),
        std::env::consts::OS
    )
}
