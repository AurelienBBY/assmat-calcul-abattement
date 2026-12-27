use serde_json::Value;

/// Égalité comme la voit l'écran : 10 et 10.0 sont le même nombre.
pub fn pareil(a: &Value, b: &Value) -> bool {
    match (a, b) {
        (Value::Number(a), Value::Number(b)) => a.as_f64() == b.as_f64(),
        (Value::Array(a), Value::Array(b)) => {
            a.len() == b.len() && a.iter().zip(b).all(|(a, b)| pareil(a, b))
        }
        (Value::Object(a), Value::Object(b)) => {
            a.len() == b.len()
                && a.iter()
                    .all(|(cle, x)| b.get(cle).is_some_and(|y| pareil(x, y)))
        }
        _ => a == b,
    }
}
