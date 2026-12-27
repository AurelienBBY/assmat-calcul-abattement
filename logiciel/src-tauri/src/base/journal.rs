//! Journal d'écriture de SQLite (fichier « -wal ») : il n'est valable qu'avec la base sur laquelle il a
//! été commencé, mais SQLite ne le vérifie pas. Si quelqu'un remet une vieille base à côté d'un journal
//! resté après une coupure, SQLite mélange les deux.
//!
//! Parade : la base porte un jeton (`application_id`, à une place fixe de sa première page). Il change
//! chaque fois que le journal est versé dans la base, et chaque journal commence par recopier la première
//! page, donc le jeton. Un journal où le jeton de la base ne figure pas vient d'une autre base.

use std::collections::HashSet;
use std::fs;
use std::io::Read;
use std::path::Path;

use rusqlite::Connection;

use super::ouverture::{a_cote, insister, longueur};
use super::{noter, Base, Erreur, Resultat};

/// Au-delà, le journal est versé dans la base.
const TAILLE_MAX: u64 = 4 * 1024 * 1024;
const PLACE_JETON: std::ops::Range<usize> = 68..72;

#[derive(Default)]
pub(super) struct Contenu {
    pages: HashSet<u32>,
    jetons: HashSet<Vec<u8>>,
}

fn entier(octets: &[u8], place: usize) -> Option<u32> {
    Some(u32::from_be_bytes(
        octets.get(place..place + 4)?.try_into().ok()?,
    ))
}

impl Contenu {
    /// Format décrit sur sqlite.org/fileformat2.html, partie 4.
    pub(super) fn lire(fichier: &Path) -> Resultat<Self> {
        let chemin = a_cote(fichier, "-wal");
        let mut c = Self::default();
        if longueur(&chemin)? == 0 {
            return Ok(c);
        }
        let octets = fs::read(chemin)?;
        let (Some(taille), Some(sel)) = (entier(&octets, 8), octets.get(16..24)) else {
            return Ok(c);
        };
        let taille = usize::try_from(taille).unwrap_or(0);
        if !(512..=65536).contains(&taille) {
            return Ok(c);
        }
        for bloc in octets
            .get(32..)
            .unwrap_or_default()
            .chunks_exact(24 + taille)
        {
            // Un autre sel : reste d'un journal précédent, que SQLite ignore aussi.
            if &bloc[8..16] != sel {
                continue;
            }
            let (entete, page) = bloc.split_at(24);
            let numero = entier(entete, 0).unwrap_or(0);
            c.pages.insert(numero);
            if numero == 1 {
                c.jetons.insert(page[PLACE_JETON].to_vec());
            }
        }
        Ok(c)
    }

    /// Un en-tête illisible n'est pas jugé ici : la suite des contrôles s'en charge.
    pub(super) fn etranger_a(&self, fichier: &Path) -> Resultat<bool> {
        let mut debut = Vec::new();
        fs::File::open(fichier)?.take(100).read_to_end(&mut debut)?;
        Ok(debut.starts_with(b"SQLite format 3\0")
            && !self.pages.is_empty()
            && debut
                .get(PLACE_JETON)
                .is_some_and(|jeton| !self.jetons.contains(jeton)))
    }

    /// `quick_check` ne voit pas la fin manquante d'une photo : SQLite la remplace par des zéros. Une page
    /// au-delà de la fin du fichier doit donc être dans le journal.
    pub(super) fn complete(&self, fichier: &Path, cx: &Connection) -> Resultat<bool> {
        let pages: u32 = cx.pragma_query_value(None, "page_count", |l| l.get(0))?;
        let taille: u32 = cx.pragma_query_value(None, "page_size", |l| l.get(0))?;
        let presentes = u32::try_from(longueur(fichier)? / u64::from(taille)).unwrap_or(u32::MAX);
        // Page réservée aux verrous, que SQLite n'écrit jamais.
        let verrous = 0x4000_0000 / taille + 1;
        Ok((presentes.saturating_add(1)..=pages).all(|p| p == verrous || self.pages.contains(&p)))
    }
}

/// Met de côté, sans le détruire, un journal qui n'est pas celui de la base.
pub(super) fn ecarter(dossier: &Path, fichier: &Path) -> Resultat<()> {
    let secondes = std::time::UNIX_EPOCH.elapsed().map_or(0, |d| d.as_secs());
    insister(|| {
        fs::rename(
            a_cote(fichier, "-wal"),
            dossier.join(format!("donnees-journal-ecarte-{secondes}.wal")),
        )
    })?;
    noter(dossier, "journal d'une autre base mis de côté");
    Ok(())
}

fn jeton(cx: &Connection) -> Resultat<i64> {
    Ok(cx.pragma_query_value(None, "application_id", |l| l.get(0))?)
}

/// Même inchangé, écrire le jeton recopie la première page dans le journal.
fn marquer(cx: &Connection, jeton: i64) -> Resultat<()> {
    Ok(cx.pragma_update(None, "application_id", jeton)?)
}

impl Base {
    /// Verse le journal dans la base et change le jeton. Une coupure à n'importe quelle étape laisse un
    /// journal qui contient le jeton de la base, l'ancien comme le nouveau.
    pub(super) fn verser_journal(&mut self) -> Resultat<()> {
        self.journal_a_marquer = true;
        marquer(&self.cx, jeton(&self.cx)?)?;
        let neuf: i64 = self
            .cx
            .query_row("SELECT abs(random() % 2147483647) + 1", [], |l| l.get(0))?;
        marquer(&self.cx, neuf)?;
        let occupe: bool = self
            .cx
            .query_row("PRAGMA wal_checkpoint(TRUNCATE)", [], |l| l.get(0))?;
        if occupe {
            return Err(Erreur::deja_ouvert("journal occupé"));
        }
        self.reprendre_journal()
    }

    /// Un journal neuf doit commencer par le jeton, même si le versement précédent s'est mal terminé.
    pub(super) fn reprendre_journal(&mut self) -> Resultat<()> {
        if self.journal_a_marquer {
            marquer(&self.cx, jeton(&self.cx)?)?;
            self.journal_a_marquer = false;
        }
        Ok(())
    }

    /// Après une écriture réussie. Un échec ici ne change rien à ce qui est enregistré : nouvel essai à la
    /// prochaine écriture.
    pub(super) fn alleger_journal(&mut self) {
        let trop_long = longueur(&a_cote(&self.fichier, "-wal")).is_ok_and(|n| n > TAILLE_MAX);
        if trop_long {
            if let Err(e) = self.verser_journal() {
                if let Some(dossier) = self.fichier.parent() {
                    noter(
                        dossier,
                        &format!("journal non versé : {:?}, {}", e.code, e.cause),
                    );
                }
            }
        }
    }
}
