use redaction_core::budget::{reading_of, BudgetView, PaygSetting, ReadingError};

#[derive(Clone, Copy)]
enum UsageKind {
    Number,
    Null,
    Absent,
}

#[derive(Clone, Copy)]
enum ResetKind {
    String,
    Empty,
    Null,
    Absent,
}

enum Expected {
    Balance {
        usage: Option<f64>,
        reset: Option<String>,
        payg: bool,
    },
    Refusal,
}

struct Vector {
    name: String,
    usage_kind: UsageKind,
    usage_value: String,
    reset_kind: ResetKind,
    reset_value: String,
    payg: PaygSetting,
    expected: Expected,
}

fn optional_number(value: &str) -> Option<f64> {
    match value {
        "-" => None,
        "NaN" => Some(f64::NAN),
        "Infinity" => Some(f64::INFINITY),
        "-Infinity" => Some(f64::NEG_INFINITY),
        _ => Some(value.parse().expect("invalid vector number")),
    }
}

fn optional_text(value: &str) -> Option<String> {
    (value != "-").then(|| value.to_owned())
}

fn boolean(value: &str) -> bool {
    match value {
        "true" => true,
        "false" => false,
        _ => panic!("invalid vector boolean"),
    }
}

fn usage_kind(value: &str) -> UsageKind {
    match value {
        "number" => UsageKind::Number,
        "null" => UsageKind::Null,
        "absent" => UsageKind::Absent,
        _ => panic!("invalid vector usage kind"),
    }
}

fn reset_kind(value: &str) -> ResetKind {
    match value {
        "string" => ResetKind::String,
        "empty" => ResetKind::Empty,
        "null" => ResetKind::Null,
        "absent" => ResetKind::Absent,
        _ => panic!("invalid vector reset kind"),
    }
}

fn payg(value: &str) -> PaygSetting {
    match value {
        "true" => PaygSetting::Literal(true),
        "false" => PaygSetting::Literal(false),
        "null" => PaygSetting::Null,
        "-" => PaygSetting::Absent,
        _ => PaygSetting::Malformed,
    }
}

fn expected(usage: &str, reset: &str, payg: &str) -> Expected {
    if payg == "-" {
        return Expected::Refusal;
    }
    Expected::Balance {
        usage: optional_number(usage),
        reset: optional_text(reset),
        payg: boolean(payg),
    }
}

fn vectors() -> Vec<Vector> {
    include_str!("../../../test/fixtures/budget-vectors.tsv")
        .lines()
        .map(|line| {
            let fields: Vec<&str> = line.split('\t').collect();
            assert_eq!(fields.len(), 9, "invalid vector");
            Vector {
                name: fields[0].to_owned(),
                usage_kind: usage_kind(fields[1]),
                usage_value: fields[2].to_owned(),
                reset_kind: reset_kind(fields[3]),
                reset_value: fields[4].to_owned(),
                payg: payg(fields[5]),
                expected: expected(fields[6], fields[7], fields[8]),
            }
        })
        .collect()
}

#[test]
fn shared_vectors_match_javascript_golden() {
    for vector in vectors() {
        let usage = match vector.usage_kind {
            UsageKind::Number => optional_number(&vector.usage_value),
            UsageKind::Null | UsageKind::Absent => None,
        };
        let reset = match vector.reset_kind {
            ResetKind::String => Some(vector.reset_value.as_str()),
            ResetKind::Empty => Some(""),
            ResetKind::Null | ResetKind::Absent => None,
        };
        let result = reading_of(BudgetView {
            usage,
            reset,
            payg: vector.payg,
        });
        match &vector.expected {
            Expected::Balance { usage, reset, payg } => {
                let balance = result.unwrap_or_else(|error| {
                    panic!("{}: unexpected refusal {:?}", vector.name, error)
                });
                assert_eq!(balance.usage, *usage, "{}", vector.name);
                assert_eq!(
                    balance.reset.as_deref(),
                    reset.as_deref(),
                    "{}",
                    vector.name
                );
                assert_eq!(balance.payg, *payg, "{}", vector.name);
            }
            Expected::Refusal => {
                let expected_error = match vector.payg {
                    PaygSetting::Absent => ReadingError::PaygAbsent,
                    PaygSetting::Null => ReadingError::PaygNull,
                    PaygSetting::Malformed => ReadingError::PaygMalformed,
                    PaygSetting::Literal(_) => {
                        panic!("{}: refusal vector has literal PAYG", vector.name)
                    }
                };
                assert_eq!(result.err(), Some(expected_error), "{}", vector.name);
            }
        }
    }
}
