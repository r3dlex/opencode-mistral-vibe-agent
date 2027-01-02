use redaction_core::allowance::{
    decide_allowance, AccountStatus, AccountView, ApiKeyInput, BudgetInput, PaygValue, PlanInput,
};
use redaction_core::budget::Balance;

enum OwnedStatus {
    Named(String),
    NonString,
}

enum OwnedPlan {
    Object {
        kind: Option<String>,
        title: Option<String>,
    },
    MissingOrInvalid,
}

enum OwnedApiKey {
    Absent,
    Null,
    Object { scope: Option<String> },
    Invalid,
}

enum OwnedPayg {
    Literal(bool),
    Absent,
    Null,
    OtherJson(String),
}

enum OwnedBudget {
    Readable {
        usage: Option<f64>,
        reset: Option<String>,
        payg: OwnedPayg,
    },
    Missing,
    Unreadable,
}

struct OwnedAccount {
    status: OwnedStatus,
    plan: OwnedPlan,
    api_key: OwnedApiKey,
    budget: OwnedBudget,
}

impl OwnedAccount {
    fn as_view(&self) -> AccountView<'_> {
        let status = match &self.status {
            OwnedStatus::Named(value) => AccountStatus::Named(value.as_str()),
            OwnedStatus::NonString => AccountStatus::NonString,
        };
        let plan = match &self.plan {
            OwnedPlan::Object { kind, title } => PlanInput::Object {
                kind: kind.as_deref(),
                title: title.as_deref(),
            },
            OwnedPlan::MissingOrInvalid => PlanInput::MissingOrInvalid,
        };
        let api_key = match &self.api_key {
            OwnedApiKey::Absent => ApiKeyInput::Absent,
            OwnedApiKey::Null => ApiKeyInput::Null,
            OwnedApiKey::Object { scope } => ApiKeyInput::Object {
                scope: scope.as_deref(),
            },
            OwnedApiKey::Invalid => ApiKeyInput::Invalid,
        };
        let budget = match &self.budget {
            OwnedBudget::Readable { usage, reset, payg } => {
                let payg_value = match payg {
                    OwnedPayg::Literal(flag) => PaygValue::Literal(*flag),
                    OwnedPayg::Absent => PaygValue::Absent,
                    OwnedPayg::Null => PaygValue::Null,
                    OwnedPayg::OtherJson(rendered) => PaygValue::OtherJson(rendered.as_str()),
                };
                BudgetInput::Readable {
                    usage: *usage,
                    reset: reset.as_deref(),
                    payg: payg_value,
                }
            }
            OwnedBudget::Missing => BudgetInput::Missing,
            OwnedBudget::Unreadable => BudgetInput::Unreadable,
        };
        AccountView {
            status,
            plan,
            api_key,
            budget,
        }
    }
}

enum ExpectedOutcome {
    Admitted(Balance),
    Refused(String),
}

struct AllowanceCase {
    name: String,
    account: OwnedAccount,
    expected: ExpectedOutcome,
}

fn parse_number(spec: &str) -> Option<f64> {
    match spec {
        "-" | "null" => None,
        "NaN" => Some(f64::NAN),
        "Infinity" => Some(f64::INFINITY),
        "-Infinity" => Some(f64::NEG_INFINITY),
        _ => Some(spec.parse().expect("invalid numeric vector field")),
    }
}

fn parse_boolean(spec: &str) -> bool {
    match spec {
        "true" => true,
        "false" => false,
        _ => panic!("invalid boolean vector field: {spec}"),
    }
}

fn parse_status(spec: &str) -> OwnedStatus {
    if let Some(value) = spec.strip_prefix("str:") {
        return OwnedStatus::Named(value.to_owned());
    }
    if matches!(spec, "absent" | "null" | "bool:true") || spec.starts_with("num:") {
        return OwnedStatus::NonString;
    }
    panic!("unsupported status token: {spec}");
}

fn parse_plan(spec: &str) -> OwnedPlan {
    if matches!(spec, "absent" | "null" | "array") || spec.starts_with("str:") {
        return OwnedPlan::MissingOrInvalid;
    }
    if matches!(spec, "obj-no-kind" | "obj-num-kind") {
        return OwnedPlan::Object {
            kind: None,
            title: Some("Pro".to_owned()),
        };
    }
    if spec == "obj-null-kind-team" {
        return OwnedPlan::Object {
            kind: None,
            title: Some("Team".to_owned()),
        };
    }
    if let Some(kind) = spec.strip_prefix("kind:") {
        return OwnedPlan::Object {
            kind: Some(kind.to_owned()),
            title: Some("Pro".to_owned()),
        };
    }
    if let Some(title_spec) = spec.strip_prefix("chat:") {
        let title = match title_spec {
            "-" | "null" | "num" => None,
            other => Some(other.to_owned()),
        };
        return OwnedPlan::Object {
            kind: Some("chat".to_owned()),
            title,
        };
    }
    panic!("unsupported plan token: {spec}");
}

fn parse_api_key(spec: &str) -> OwnedApiKey {
    match spec {
        "absent" => OwnedApiKey::Absent,
        "null" => OwnedApiKey::Null,
        "array" => OwnedApiKey::Invalid,
        "obj-no-scope" | "obj-null-scope" | "obj-num-scope" => OwnedApiKey::Object { scope: None },
        _ if spec.starts_with("str:") => OwnedApiKey::Invalid,
        _ => {
            let scope = spec
                .strip_prefix("scope:")
                .unwrap_or_else(|| panic!("unsupported apiKey token: {spec}"));
            OwnedApiKey::Object {
                scope: Some(scope.to_owned()),
            }
        }
    }
}

fn parse_readable_budget(payload: &str) -> OwnedBudget {
    let parts: Vec<&str> = payload.split('|').collect();
    assert_eq!(parts.len(), 3, "invalid readable budget payload: {payload}");
    let reset = match parts[1] {
        "-" | "null" => None,
        "empty" => Some(String::new()),
        value => Some(value.to_owned()),
    };
    OwnedBudget::Readable {
        usage: parse_number(parts[0]),
        reset,
        payg: OwnedPayg::Literal(parse_boolean(parts[2])),
    }
}

fn parse_budget(spec: &str) -> OwnedBudget {
    match spec {
        "absent" | "null" | "bool:false" | "bool:true" => OwnedBudget::Missing,
        "array" | "bad-usage" | "bad-reset" => OwnedBudget::Unreadable,
        "payg-absent" => OwnedBudget::Readable {
            usage: Some(12.5),
            reset: None,
            payg: OwnedPayg::Absent,
        },
        "payg-null" => OwnedBudget::Readable {
            usage: Some(12.5),
            reset: None,
            payg: OwnedPayg::Null,
        },
        "payg-obj" => OwnedBudget::Readable {
            usage: Some(12.5),
            reset: None,
            payg: OwnedPayg::OtherJson("{}".to_owned()),
        },
        "payg-arr" => OwnedBudget::Readable {
            usage: Some(12.5),
            reset: None,
            payg: OwnedPayg::OtherJson("[]".to_owned()),
        },
        _ => {
            if spec.starts_with("str:") {
                return OwnedBudget::Missing;
            }
            if let Some(raw) = spec.strip_prefix("payg-str:") {
                return OwnedBudget::Readable {
                    usage: Some(12.5),
                    reset: None,
                    payg: OwnedPayg::OtherJson(format!("\"{raw}\"")),
                };
            }
            if let Some(raw) = spec.strip_prefix("payg-num:") {
                return OwnedBudget::Readable {
                    usage: Some(12.5),
                    reset: None,
                    payg: OwnedPayg::OtherJson(raw.to_owned()),
                };
            }
            if let Some(payload) = spec.strip_prefix("ok:") {
                return parse_readable_budget(payload);
            }
            panic!("unsupported budget token: {spec}");
        }
    }
}

fn parse_expected(spec: &str) -> ExpectedOutcome {
    if let Some(message) = spec.strip_prefix("refused:") {
        return ExpectedOutcome::Refused(message.to_owned());
    }
    if let Some(payload) = spec.strip_prefix("balance:") {
        let parts: Vec<&str> = payload.split('|').collect();
        assert_eq!(parts.len(), 3, "invalid expected balance: {spec}");
        let reset = (parts[1] != "-").then(|| parts[1].to_owned());
        return ExpectedOutcome::Admitted(Balance {
            usage: parse_number(parts[0]),
            reset,
            payg: parse_boolean(parts[2]),
        });
    }
    panic!("unsupported expected token: {spec}");
}

fn cases() -> Vec<AllowanceCase> {
    include_str!("../../../test/fixtures/allowance-vectors.tsv")
        .lines()
        .map(|line| {
            let fields: Vec<&str> = line.split('\t').collect();
            assert_eq!(fields.len(), 6, "invalid allowance vector line");
            AllowanceCase {
                name: fields[0].to_owned(),
                account: OwnedAccount {
                    status: parse_status(fields[1]),
                    plan: parse_plan(fields[2]),
                    api_key: parse_api_key(fields[3]),
                    budget: parse_budget(fields[4]),
                },
                expected: parse_expected(fields[5]),
            }
        })
        .collect()
}

#[test]
fn shared_vectors_match_javascript_golden() {
    for item in cases() {
        let actual = decide_allowance(item.account.as_view());
        match item.expected {
            ExpectedOutcome::Admitted(expected_balance) => {
                let balance = actual.unwrap_or_else(|message| {
                    panic!(
                        "{}: expected admitted balance, got refusal {}",
                        item.name, message
                    )
                });
                assert_eq!(balance, expected_balance, "{}", item.name);
            }
            ExpectedOutcome::Refused(expected_message) => {
                let message = actual.err().unwrap_or_else(|| {
                    panic!("{}: expected refusal, got admitted balance", item.name)
                });
                assert_eq!(message, expected_message, "{}", item.name);
            }
        }
    }
}
