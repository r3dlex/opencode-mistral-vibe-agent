use redaction_core::identity::{require_identity, IDENTITY_REFUSED};

struct Vector {
    name: String,
    kind: String,
    value: String,
    expected: String,
}

fn vectors() -> Vec<Vector> {
    include_str!("../../../test/fixtures/identity-vectors.tsv")
        .lines()
        .map(|line| {
            let fields: Vec<&str> = line.split('\t').collect();
            assert_eq!(fields.len(), 4, "invalid vector");
            Vector {
                name: fields[0].to_owned(),
                kind: fields[1].to_owned(),
                value: fields[2].to_owned(),
                expected: fields[3].to_owned(),
            }
        })
        .collect()
}

fn id_of(vector: &Vector) -> Option<&str> {
    match vector.kind.as_str() {
        "string" => Some(if vector.value == "-" {
            ""
        } else {
            vector.value.as_str()
        }),
        "absent" | "null" | "number" | "boolean" | "object" | "array" => None,
        other => panic!("{}: invalid id kind {}", vector.name, other),
    }
}

#[test]
fn shared_vectors_match_javascript_golden() {
    for vector in vectors() {
        let result = require_identity(id_of(&vector));
        match (result, vector.expected.as_str()) {
            (Ok(()), "ok") => {}
            (Ok(()), expected) => {
                panic!("{}: expected refusal, got ok ({})", vector.name, expected)
            }
            (Err(message), "ok") => panic!("{}: expected ok, got refusal {}", vector.name, message),
            (Err(message), expected) => assert_eq!(message, expected, "{}", vector.name),
        }
    }
}

#[test]
fn refusal_message_is_the_frozen_sentence() {
    assert_eq!(
        IDENTITY_REFUSED,
        "r3dlex-mistral-acp: Vibe's identity/read answer carries no identity, so the request is refused"
    );
}
