use rusqlite::{params, OptionalExtension};

use super::modele::*;
use super::{Base, Code, Erreur, Resultat};

/// À tenir égal à `PHOTO_MAX` de contrat.ts (un essai le vérifie).
pub const PHOTO_MAX: usize = 12 * 1024 * 1024;

fn type_photo(contenu: &[u8]) -> Option<TypePhoto> {
    if contenu.starts_with(b"\xff\xd8\xff") {
        Some(TypePhoto::Jpeg)
    } else if contenu.starts_with(b"\x89PNG\r\n\x1a\n") {
        Some(TypePhoto::Png)
    } else {
        None
    }
}

impl Base {
    pub fn ecrire_photo(&mut self, r: ReferencePhoto, contenu: &[u8]) -> Resultat<InfoPhoto> {
        let refus = |message| Erreur::nouvelle(Code::PhotoRefusee, message, contenu.len());
        let type_ = type_photo(contenu).ok_or_else(|| refus("Ce fichier n'est pas une photo JPEG ou PNG."))?;
        if contenu.len() > PHOTO_MAX {
            return Err(refus("Cette photo est trop lourde."));
        }
        let octets = i64::try_from(contenu.len()).map_err(Erreur::autre)?;
        self.ecrire(|tx| {
            tx.execute(
                "INSERT OR REPLACE INTO photo (annee, mois, face, type, modifie_le, contenu) VALUES (?, ?, ?, ?, ?, ?)",
                params![r.annee, r.mois, r.face, type_, r.modifie_le, contenu],
            )?;
            Ok(())
        })?;
        Ok(InfoPhoto { annee: r.annee, mois: r.mois, face: r.face, type_, octets, modifie_le: r.modifie_le })
    }

    pub fn lire_photo(&self, annee: NumeroAnnee, mois: NumeroMois, face: Face) -> Resultat<Vec<u8>> {
        self.cx
            .query_row("SELECT contenu FROM photo WHERE annee = ? AND mois = ? AND face = ?", params![annee, mois, face], |l| l.get(0))
            .optional()?
            .ok_or_else(|| Erreur::nouvelle(Code::Introuvable, "Cette photo n'existe pas.", ""))
    }

    /// Sans effet si la photo n'existe pas.
    pub fn supprimer_photo(&mut self, annee: NumeroAnnee, mois: NumeroMois, face: Face) -> Resultat<()> {
        self.ecrire(|tx| {
            tx.execute("DELETE FROM photo WHERE annee = ? AND mois = ? AND face = ?", params![annee, mois, face])?;
            Ok(())
        })
    }

    pub fn lister_photos(&self) -> Resultat<Vec<InfoPhoto>> {
        let mut requete = self
            .cx
            .prepare_cached("SELECT annee, mois, face, type, length(contenu), modifie_le FROM photo ORDER BY annee, mois, face")?;
        let photos = requete
            .query_map([], |l| {
                Ok(InfoPhoto {
                    annee: l.get(0)?,
                    mois: l.get(1)?,
                    face: l.get(2)?,
                    type_: l.get(3)?,
                    octets: l.get(4)?,
                    modifie_le: l.get(5)?,
                })
            })?
            .collect::<Result<_, _>>()?;
        Ok(photos)
    }
}
