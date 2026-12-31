pub const IDENTITY_REFUSED: &str =
    "r3dlex-mistral-acp: Vibe's identity/read answer carries no identity, so the request is refused";

pub fn require_identity(id: Option<&str>) -> Result<(), &'static str> {
    match id {
        Some(value) if !value.is_empty() => Ok(()),
        _ => Err(IDENTITY_REFUSED),
    }
}
