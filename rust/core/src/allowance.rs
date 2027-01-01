use crate::budget::{reading_of, Balance, BudgetView, PaygSetting, ReadingError};

const SUBSCRIPTION_PLAN: &str = "chat";
const ORGANISATION_PLAN_TITLE: &str = "Team";
const VIBE_KEY_SCOPE: &str = "vibe";

pub const TEAM_PLAN_REFUSED: &str = "r3dlex-mistral-acp: Vibe reports the Team plan, an organisation-managed deployment. This provider supports local, non-managed deployments only, so the request is refused.";

pub const BUDGET_MISSING_REFUSED: &str = "r3dlex-mistral-acp: Vibe could not read a budget view for this account, so which allowance a turn draws on cannot be established, and this provider refuses to run without it. Check the account at admin.mistral.ai, then retry. The account answer carried no budget view, which is what Vibe reports when its billing read fails or exceeds its grace period, and also when the plan has no Vibe budget to report.";

pub const BUDGET_UNREADABLE_REFUSED: &str = "r3dlex-mistral-acp: Vibe's budget view is a shape this build cannot read, so which allowance a turn draws on cannot be established, and this provider refuses to run without it. Upgrade the plugin, or check the account at admin.mistral.ai and retry.";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AccountStatus<'a> {
    Named(&'a str),
    NonString,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PlanInput<'a> {
    Object {
        kind: Option<&'a str>,
        title: Option<&'a str>,
    },
    MissingOrInvalid,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ApiKeyInput<'a> {
    Absent,
    Null,
    Object { scope: Option<&'a str> },
    Invalid,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PaygValue<'a> {
    Literal(bool),
    Absent,
    Null,
    OtherJson(&'a str),
}

#[derive(Debug, Clone, Copy)]
pub enum BudgetInput<'a> {
    Readable {
        usage: Option<f64>,
        reset: Option<&'a str>,
        payg: PaygValue<'a>,
    },
    Missing,
    Unreadable,
}

#[derive(Debug, Clone, Copy)]
pub struct AccountView<'a> {
    pub status: AccountStatus<'a>,
    pub plan: PlanInput<'a>,
    pub api_key: ApiKeyInput<'a>,
    pub budget: BudgetInput<'a>,
}

fn status_refused(status: Option<&str>) -> String {
    let rendered = match status {
        Some(value) => format!("`{value}`"),
        None => "as unknown".to_owned(),
    };
    format!(
        "r3dlex-mistral-acp: Vibe reports the account status {rendered} for the selected model, so the request is refused before any inference. Vibe answers `unavailable` when the selected model's provider is not its Mistral inference backend, when no Mistral provider is configured, or when the account read failed; `unauthorized` and `missing_key` mean the credential was rejected or absent."
    )
}

fn plan_refused(kind: Option<&str>) -> String {
    let rendered = match kind {
        Some(value) => format!("`{value}`"),
        None => "as missing".to_owned(),
    };
    format!(
        "r3dlex-mistral-acp: Vibe reports the plan kind {rendered}, but only the subscription chat plan (plan kind `chat`) on Vibe's official sign-in may run here. An API plan, Mistral Code or an unknown plan is billed to an allowance this provider never uses. Sign in with `vibe --setup` on a Vibe subscription account and retry."
    )
}

fn api_key_refused(scope: Option<&str>) -> String {
    let rendered = match scope {
        Some(value) => format!("`{value}`"),
        None => "missing".to_owned(),
    };
    format!(
        "r3dlex-mistral-acp: Vibe reports an API key with the scope {rendered}, so the request is refused. Only a Vibe-scoped key (scope `vibe`) — what the official `vibe --setup` sign-in stores — or Vibe's own user token may run here; a workspace key or a Mistral Code key draws on another allowance."
    )
}

fn payg_refused(named_setting: &str) -> String {
    format!(
        "r3dlex-mistral-acp: Vibe reports no pay-as-you-go setting on this Mistral account (budget.paygEnabled is {named_setting}), and only a literal boolean says whether usage past the allowance is billed. This provider follows the account's own setting and cannot follow one it cannot read, so the request is refused. Set the top-up's state for Vibe at admin.mistral.ai and retry."
    )
}

pub fn decide_allowance(account: AccountView<'_>) -> Result<Balance, String> {
    match account.status {
        AccountStatus::Named("ready") => {}
        AccountStatus::Named(other) => return Err(status_refused(Some(other))),
        AccountStatus::NonString => return Err(status_refused(None)),
    }

    match account.plan {
        PlanInput::Object {
            kind: Some(SUBSCRIPTION_PLAN),
            title,
        } => {
            if title == Some(ORGANISATION_PLAN_TITLE) {
                return Err(TEAM_PLAN_REFUSED.to_owned());
            }
        }
        PlanInput::Object {
            kind: Some(other), ..
        } => return Err(plan_refused(Some(other))),
        PlanInput::Object { kind: None, .. } | PlanInput::MissingOrInvalid => {
            return Err(plan_refused(None))
        }
    }

    match account.api_key {
        ApiKeyInput::Absent | ApiKeyInput::Null => {}
        ApiKeyInput::Object {
            scope: Some(VIBE_KEY_SCOPE),
        } => {}
        ApiKeyInput::Object { scope: Some(other) } => return Err(api_key_refused(Some(other))),
        ApiKeyInput::Object { scope: None } | ApiKeyInput::Invalid => {
            return Err(api_key_refused(None))
        }
    }

    match account.budget {
        BudgetInput::Missing => Err(BUDGET_MISSING_REFUSED.to_owned()),
        BudgetInput::Unreadable => Err(BUDGET_UNREADABLE_REFUSED.to_owned()),
        BudgetInput::Readable { usage, reset, payg } => {
            let setting = match payg {
                PaygValue::Literal(value) => PaygSetting::Literal(value),
                PaygValue::Absent => PaygSetting::Absent,
                PaygValue::Null => PaygSetting::Null,
                PaygValue::OtherJson(_) => PaygSetting::Malformed,
            };
            reading_of(BudgetView {
                usage,
                reset,
                payg: setting,
            })
            .map_err(|error| match error {
                ReadingError::PaygAbsent => payg_refused("absent"),
                ReadingError::PaygNull => payg_refused("null"),
                ReadingError::PaygMalformed => match payg {
                    PaygValue::OtherJson(rendered) => payg_refused(rendered),
                    PaygValue::Literal(_) | PaygValue::Absent | PaygValue::Null => {
                        payg_refused("absent")
                    }
                },
            })
        }
    }
}
