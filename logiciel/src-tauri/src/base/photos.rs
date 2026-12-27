use rusqlite::{params, Connection, OptionalExtension};

use sha2::{Digest, Sha256};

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

fn empreinte(contenu: &[u8]) -> String {
    Sha256::digest(contenu)
        .iter()
        .map(|o| format!("{o:02x}"))
        .collect()
}

/// Relit chaque photo en entier. Rend leur nombre.
pub(super) fn verifier_toutes(cx: &Connection) -> Resultat<u32> {
    let mut requete = cx.prepare("SELECT annee, mois, face, type, empreinte_sha256, contenu FROM photo ORDER BY annee, mois, face")?;
    let mut lignes = requete.query([])?;
    let mut nombre = 0;
    while let Some(l) = lignes.next()? {
        let (annee, mois, face): (NumeroAnnee, NumeroMois, Face) =
            (l.get(0)?, l.get(1)?, l.get(2)?);
        let (type_, attendue): (TypePhoto, String) = (l.get(3)?, l.get(4)?);
        let contenu = l
            .get_ref(5)?
            .as_blob()
            .map_err(|_| Erreur::abime("photo sans contenu"))?;
        if type_photo(contenu) != Some(type_) || empreinte(contenu) != attendue {
            let face = if face == Face::Recto {
                "recto"
            } else {
                "verso"
            };
            return Err(Erreur::nouvelle(
                Code::FichierAbime,
                format!(
                    "Une photo est abîmée : fiche du {:02}/{}, {face}. Supprimez-la ou remplacez-la dans ce mois, puis recommencez.",
                    mois.valeur(),
                    annee.valeur()
                ),
                "photo altérée",
            ));
        }
        nombre += 1;
    }
    Ok(nombre)
}

impl Base {
    pub fn ecrire_photo(&mut self, r: ReferencePhoto, contenu: &[u8]) -> Resultat<InfoPhoto> {
        let refus = |message| Erreur::nouvelle(Code::PhotoRefusee, message, "");
        let type_ = type_photo(contenu)
            .ok_or_else(|| refus("Ce fichier n'est pas une photo JPEG ou PNG."))?;
        if contenu.len() > PHOTO_MAX {
            return Err(refus("Cette photo est trop lourde."));
        }
        let octets = i64::try_from(contenu.len()).map_err(|_| Erreur::autre("taille de photo"))?;
        self.ecrire(|tx| {
            tx.execute(
                "INSERT OR REPLACE INTO photo (annee, mois, face, type, modifie_le, empreinte_sha256, contenu) VALUES (?, ?, ?, ?, ?, ?, ?)",
                params![r.annee, r.mois, r.face, type_, r.modifie_le, empreinte(contenu), contenu],
            )?;
            // Photo annoncée par la reprise : la voilà.
            tx.execute(
                "UPDATE reprise_photo SET etat = 'reprise' WHERE annee = ? AND mois = ? AND face = ? AND modifie_le = ? AND etat = 'attendue'",
                params![r.annee, r.mois, r.face, r.modifie_le],
            )?;
            Ok(())
        })?;
        Ok(InfoPhoto {
            annee: r.annee,
            mois: r.mois,
            face: r.face,
            type_,
            octets,
            modifie_le: r.modifie_le,
        })
    }

    pub fn lire_photo(
        &self,
        annee: NumeroAnnee,
        mois: NumeroMois,
        face: Face,
    ) -> Resultat<Vec<u8>> {
        let (contenu, attendue): (Vec<u8>, String) = self
            .cx
            .query_row(
                "SELECT contenu, empreinte_sha256 FROM photo WHERE annee = ? AND mois = ? AND face = ?",
                params![annee, mois, face],
                |l| Ok((l.get(0)?, l.get(1)?)),
            )
            .optional()?
            .ok_or_else(|| Erreur::nouvelle(Code::Introuvable, "Cette photo n'existe pas.", ""))?;
        if empreinte(&contenu) != attendue {
            return Err(Erreur::nouvelle(
                Code::FichierAbime,
                "Cette photo est abîmée. Vos autres données ne sont pas touchées. Vous pouvez ajouter la photo de nouveau.",
                "photo altérée",
            ));
        }
        Ok(contenu)
    }

    /// Sans effet si la photo n'existe pas.
    pub fn supprimer_photo(
        &mut self,
        annee: NumeroAnnee,
        mois: NumeroMois,
        face: Face,
    ) -> Resultat<()> {
        self.ecrire(|tx| {
            tx.execute(
                "DELETE FROM photo WHERE annee = ? AND mois = ? AND face = ?",
                params![annee, mois, face],
            )?;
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
