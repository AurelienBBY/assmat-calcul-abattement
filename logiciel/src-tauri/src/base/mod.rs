//! Base de données, sans rien savoir de la fenêtre. Aucun calcul métier : on range et on rend.

mod ecriture;
mod erreur;
mod lecture;
pub mod modele;
mod ouverture;
mod photos;

pub use erreur::{Code, Erreur, Resultat, DONNEE_REFUSEE};
pub use ouverture::{Base, FICHIER, MONTEES};
pub use photos::PHOTO_MAX;
