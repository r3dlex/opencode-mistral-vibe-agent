use redaction_core::budget::{reading_of, BudgetView};

struct Vector {
    name: String,
    usage_kind: String,
    usage_value: String,
    reset_kind: String,
    reset_value: String,
    payg: bool,
    expected_usage: Option<f64>,
    expected_reset: Option<String>,
    expected_payg: bool,
}

fn optional_number(value: &str) -> Option<f64> {
    (value != "-").then(|| value.parse().expect("invalid vector number"))
}

fn optional_text(value: &str) -> Option<String> {
    (value != "-").then(|| value.to_owned())
}

fn vectors() -> Vec<Vector> {
    include_str!("../../../test/fixtures/budget-vectors.tsv")
        .lines()
        .map(|line| {
            let fields: Vec<&str> = line.split('\t').collect();
            assert_eq!(fields.len(), 9, "invalid vector");
            Vector {
                name: fields[0].to_owned(),
                usage_kind: fields[1].to_owned(),
                usage_value: fields[2].to_owned(),
                reset_kind: fields[3].to_owned(),
                reset_value: fields[4].to_owned(),
                payg: fields[5].parse().expect("invalid vector payg"),
                expected_usage: optional_number(fields[6]),
                expected_reset: optional_text(fields[7]),
                expected_payg: fields[8].parse().expect("invalid expected payg"),
            }
        })
        .collect()
}

#[test]
fn shared_vectors_match_javascript_golden() {
    for vector in vectors() {
        let usage = match vector.usage_kind.as_str() {
            "number" => optional_number(&vector.usage_value),
            "null" | "absent" => None,
            other => panic!("{}: invalid usage kind {}", vector.name, other),
        };
        let reset = match vector.reset_kind.as_str() {
            "string" => Some(vector.reset_value.as_str()),
            "empty" => Some(""),
            "null" | "absent" => None,
            other => panic!("{}: invalid reset kind {}", vector.name, other),
        };
        let balance = reading_of(BudgetView {
            usage,
            reset,
            payg: Some(vector.payg),
        });
        assert_eq!(balance.usage, vector.expected_usage, "{}", vector.name);
        assert_eq!(balance.reset, vector.expected_reset, "{}", vector.name);
        assert_eq!(balance.payg, Some(vector.expected_payg), "{}", vector.name);
    }
}
