use std::borrow::Cow;

use rusqlite::{ffi, ErrorCode};
use serde::Serialize;

/// Mêmes codes que `CodeErreur` dans src/stockage/contrat.ts.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum Code {
    FichierAbime,
    VersionRecente,
    DejaOuvert,
    DonneesDisparues,
    LectureSeule,
    DisquePlein,
    PhotoRefusee,
    Introuvable,
    Autre,
}

/// `message` est affiché tel quel. `cause` va dans le journal technique : jamais de donnée saisie ni de
/// chemin dedans, seulement des mots fixes, des numéros d'erreur et des noms de tables.
#[derive(Debug, Serialize)]
pub struct Erreur {
    pub code: Code,
    pub message: Cow<'static, str>,
    #[serde(skip)]
    pub cause: String,
}

pub type Resultat<T> = Result<T, Erreur>;

impl Erreur {
    pub fn nouvelle(
        code: Code,
        message: impl Into<Cow<'static, str>>,
        cause: impl Into<String>,
    ) -> Self {
        Self {
            code,
            message: message.into(),
            cause: cause.into(),
        }
    }
    pub fn abime(cause: impl Into<String>) -> Self {
        Self::nouvelle(
            Code::FichierAbime,
            "Le fichier de vos données est abîmé. Il n'a pas été modifié. Vous pourrez repartir de votre dernière copie.",
            cause,
        )
    }
    pub fn deja_ouvert(cause: impl Into<String>) -> Self {
        Self::nouvelle(
            Code::DejaOuvert,
            "Le logiciel est déjà ouvert dans une autre fenêtre. Fermez-la, puis réessayez.",
            cause,
        )
    }
    pub fn disparues() -> Self {
        Self::nouvelle(
            Code::DonneesDisparues,
            "Le fichier de vos données a disparu. Il a peut-être été déplacé ou supprimé. Rien n'a été créé à sa place.",
            "base absente",
        )
    }
    pub fn toujours_la() -> Self {
        Self::nouvelle(
            Code::Autre,
            "Le logiciel n'a pas constaté de disparition de vos données : il ne repart pas de zéro. Rien n'a été modifié.",
            "repartir de zéro refusé",
        )
    }
    pub fn lecture_seule(cause: impl Into<String>) -> Self {
        Self::nouvelle(
            Code::LectureSeule,
            "Vos données sont protégées contre l'écriture : le logiciel ne peut rien enregistrer. Retirez cette protection, ou demandez de l'aide, puis réessayez.",
            cause,
        )
    }
    pub fn disque_plein(cause: impl Into<String>) -> Self {
        Self::nouvelle(
            Code::DisquePlein,
            "Il n'y a plus assez de place sur l'ordinateur. Le dernier changement n'est pas enregistré.",
            cause,
        )
    }
    pub fn refusee(cause: impl Into<String>) -> Self {
        Self::nouvelle(
            Code::Autre,
            "Ces données ne sont pas valables. Rien n'a été enregistré.",
            cause,
        )
    }
    pub fn autre(cause: impl Into<String>) -> Self {
        Self::nouvelle(
            Code::Autre,
            "L'ordinateur n'a pas pu lire ou enregistrer vos données. Fermez le logiciel, puis ouvrez-le de nouveau.",
            cause,
        )
    }
    /// À l'ouverture, aucun changement n'est en cours : le message ne doit pas en inquiéter.
    pub(super) fn a_l_ouverture(self) -> Self {
        let message = match self.code {
            Code::DisquePlein => {
                "Il n'y a plus assez de place sur l'ordinateur pour ouvrir vos données. Elles sont intactes. Libérez de la place, puis réessayez.".into()
            }
            _ => self.message,
        };
        Self { message, ..self }
    }
}

impl From<rusqlite::Error> for Erreur {
    fn from(e: rusqlite::Error) -> Self {
        use rusqlite::Error as E;
        match &e {
            E::SqliteFailure(f, detail) => {
                let mut cause = format!(
                    "SQLite {} ({})",
                    f.extended_code,
                    ffi::code_to_str(f.extended_code)
                );
                match (f.code, f.extended_code) {
                    (ErrorCode::DatabaseCorrupt | ErrorCode::NotADatabase, _)
                    | (_, ffi::SQLITE_IOERR_CORRUPTFS) => Self::abime(cause),
                    (ErrorCode::DatabaseBusy | ErrorCode::DatabaseLocked, _) => {
                        Self::deja_ouvert(cause)
                    }
                    (ErrorCode::DiskFull, _) | (_, ffi::SQLITE_IOERR_SHMSIZE) => {
                        Self::disque_plein(cause)
                    }
                    (
                        ErrorCode::ReadOnly | ErrorCode::CannotOpen | ErrorCode::PermissionDenied,
                        _,
                    ) => Self::lecture_seule(cause),
                    (ErrorCode::ConstraintViolation | ErrorCode::TooBig, _) => {
                        // Ce détail ne cite que la règle ou la colonne, jamais la valeur.
                        cause.extend(detail.iter().flat_map(|d| [" ", d.as_str()]));
                        Self::refusee(cause)
                    }
                    _ => Self::autre(cause),
                }
            }
            // Une valeur lue que le logiciel n'aurait jamais écrite.
            E::FromSqlConversionFailure(colonne, ..)
            | E::InvalidColumnType(colonne, ..)
            | E::IntegralValueOutOfRange(colonne, _) => {
                Self::abime(format!("valeur inattendue, colonne {colonne}"))
            }
            _ => Self::autre("demande à la base mal formée"),
        }
    }
}

impl From<std::io::Error> for Erreur {
    fn from(e: std::io::Error) -> Self {
        use std::io::ErrorKind::{
            PermissionDenied, QuotaExceeded, ReadOnlyFilesystem, StorageFull,
        };
        let cause = format!("fichier : {:?}, système {:?}", e.kind(), e.raw_os_error());
        match e.kind() {
            StorageFull | QuotaExceeded => Self::disque_plein(cause),
            PermissionDenied | ReadOnlyFilesystem => Self::lecture_seule(cause),
            _ => Self::autre(cause),
        }
    }
}
