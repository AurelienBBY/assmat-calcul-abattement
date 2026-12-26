//! Base de données, sans rien savoir de la fenêtre. Aucun calcul métier : on range et on rend.

mod ecriture;
mod erreur;
mod journal;
mod lecture;
pub mod modele;
mod ouverture;
mod photos;
mod trace;

pub use erreur::{Code, Erreur, Resultat};
pub use ouverture::{insister, Base, FICHIER, MONTEES};
pub use photos::PHOTO_MAX;
pub use trace::noter;
