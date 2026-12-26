use rusqlite::{ffi, ErrorCode};
use serde::Serialize;

/// Mêmes codes que `CodeErreur` dans src/stockage/contrat.ts.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum Code {
    FichierAbime,
    VersionRecente,
    DejaOuvert,
    DisquePlein,
    PhotoRefusee,
    Introuvable,
    Autre,
}

/// `message` est affiché tel quel ; `cause` est technique et ne quitte pas ce côté.
#[derive(Debug, Serialize)]
pub struct Erreur {
    pub code: Code,
    pub message: &'static str,
    #[serde(skip)]
    pub cause: String,
}

pub type Resultat<T> = Result<T, Erreur>;

pub const DONNEE_REFUSEE: &str = "Ces données ne sont pas valables. Rien n'a été enregistré.";

impl Erreur {
    pub fn nouvelle(code: Code, message: &'static str, cause: impl ToString) -> Self {
        Self { code, message, cause: cause.to_string() }
    }
    pub fn abime(cause: impl ToString) -> Self {
        Self::nouvelle(
            Code::FichierAbime,
            "Le fichier de vos données est abîmé. Il n'a pas été modifié. Vous pourrez repartir de votre dernière copie.",
            cause,
        )
    }
    pub fn deja_ouvert(cause: impl ToString) -> Self {
        Self::nouvelle(
            Code::DejaOuvert,
            "Le logiciel est déjà ouvert dans une autre fenêtre. Fermez-la, puis réessayez.",
            cause,
        )
    }
    pub fn disque_plein(cause: impl ToString) -> Self {
        Self::nouvelle(
            Code::DisquePlein,
            "Il n'y a plus assez de place sur l'ordinateur. Le dernier changement n'est pas enregistré.",
            cause,
        )
    }
    pub fn refusee(cause: impl ToString) -> Self {
        Self::nouvelle(Code::Autre, DONNEE_REFUSEE, cause)
    }
    pub fn autre(cause: impl ToString) -> Self {
        Self::nouvelle(
            Code::Autre,
            "L'ordinateur n'a pas pu lire ou enregistrer vos données. Fermez le logiciel, puis ouvrez-le de nouveau.",
            cause,
        )
    }
}

impl From<rusqlite::Error> for Erreur {
    fn from(e: rusqlite::Error) -> Self {
        use rusqlite::Error as E;
        match &e {
            E::SqliteFailure(f, _) => match (f.code, f.extended_code) {
                (ErrorCode::DatabaseCorrupt | ErrorCode::NotADatabase, _)
                | (_, ffi::SQLITE_IOERR_CORRUPTFS) => Self::abime(e),
                (ErrorCode::DatabaseBusy | ErrorCode::DatabaseLocked, _) => Self::deja_ouvert(e),
                (ErrorCode::DiskFull, _) | (_, ffi::SQLITE_IOERR_SHMSIZE) => Self::disque_plein(e),
                (ErrorCode::ConstraintViolation | ErrorCode::TooBig, _) => Self::refusee(e),
                _ => Self::autre(e),
            },
            // Une valeur lue que le logiciel n'aurait jamais écrite.
            E::FromSqlConversionFailure(..)
            | E::InvalidColumnType(..)
            | E::IntegralValueOutOfRange(..) => Self::abime(e),
            _ => Self::autre(e),
        }
    }
}

impl From<std::io::Error> for Erreur {
    fn from(e: std::io::Error) -> Self {
        use std::io::ErrorKind::{QuotaExceeded, StorageFull};
        if matches!(e.kind(), StorageFull | QuotaExceeded) {
            Self::disque_plein(e)
        } else {
            Self::autre(e)
        }
    }
}
