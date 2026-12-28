use redaction_core::{sanitize_utf16, Tail, DEFAULT_LIMIT, DEFAULT_TAIL_LIMIT};

struct Vector {
    name: String,
    operation: String,
    limit: Option<i64>,
    cap: Option<i64>,
    chunks: Vec<Vec<u16>>,
    expected: Vec<u16>,
}

fn decode_hex(value: &str) -> Vec<u16> {
    if value == "-" {
        return Vec::new();
    }
    assert_eq!(value.len() % 4, 0, "invalid UTF-16 hex length");
    value
        .as_bytes()
        .chunks(4)
        .map(|digits| {
            let digits = std::str::from_utf8(digits).expect("hex is ASCII");
            u16::from_str_radix(digits, 16).expect("valid UTF-16 hex")
        })
        .collect()
}

fn optional_number(value: &str) -> Option<i64> {
    if value == "-" {
        None
    } else {
        Some(value.parse().expect("valid vector number"))
    }
}

fn vectors() -> Vec<Vector> {
    include_str!("../../../test/fixtures/redaction-vectors.tsv")
        .lines()
        .map(|line| {
            let fields: Vec<&str> = line.split('\t').collect();
            assert_eq!(fields.len(), 6, "invalid vector");
            Vector {
                name: fields[0].to_owned(),
                operation: fields[1].to_owned(),
                limit: optional_number(fields[2]),
                cap: optional_number(fields[3]),
                chunks: if fields[4] == "-" {
                    Vec::new()
                } else {
                    fields[4].split(',').map(decode_hex).collect()
                },
                expected: decode_hex(fields[5]),
            }
        })
        .collect()
}

#[test]
fn shared_vectors_match_javascript_golden() {
    for vector in vectors() {
        match vector.operation.as_str() {
            "sanitize" => {
                assert_eq!(vector.chunks.len(), 1, "{}", vector.name);
                let actual =
                    sanitize_utf16(&vector.chunks[0], vector.limit.unwrap_or(DEFAULT_LIMIT));
                assert_eq!(actual, vector.expected, "{}", vector.name);
            }
            "tail" => {
                let mut tail = match vector.limit {
                    Some(limit) => Tail::new(limit),
                    None => Tail::default(),
                };
                for chunk in &vector.chunks {
                    tail.push_utf16(chunk);
                }
                let cap = vector.cap.unwrap_or(DEFAULT_LIMIT);
                let first = tail.read_utf16(cap);
                let second = tail.read_utf16(cap);
                assert_eq!(first, vector.expected, "{}", vector.name);
                assert_eq!(second, vector.expected, "{}", vector.name);
            }
            _ => panic!("unknown operation"),
        }
    }
}

#[test]
fn default_tail_limit_is_the_javascript_default() {
    assert_eq!(DEFAULT_TAIL_LIMIT, 8 * 1024);
}
