#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PaygSetting {
    Literal(bool),
    Null,
    Absent,
    Malformed,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ReadingError {
    PaygAbsent,
    PaygNull,
    PaygMalformed,
}

pub struct BudgetView<'a> {
    pub usage: Option<f64>,
    pub reset: Option<&'a str>,
    pub payg: PaygSetting,
}

#[derive(Debug, PartialEq)]
pub struct Balance {
    pub usage: Option<f64>,
    pub reset: Option<String>,
    pub payg: bool,
}

fn reset_day(value: &str) -> Option<String> {
    let bytes = value.as_bytes();
    if bytes.len() < 10 {
        return None;
    }
    let digits = [0, 1, 2, 3, 5, 6, 8, 9];
    if !digits.iter().all(|index| bytes[*index].is_ascii_digit())
        || bytes[4] != b'-'
        || bytes[7] != b'-'
    {
        return None;
    }
    Some(value[..10].to_owned())
}

pub fn reading_of(view: BudgetView<'_>) -> Result<Balance, ReadingError> {
    let payg = match view.payg {
        PaygSetting::Literal(value) => value,
        PaygSetting::Absent => return Err(ReadingError::PaygAbsent),
        PaygSetting::Null => return Err(ReadingError::PaygNull),
        PaygSetting::Malformed => return Err(ReadingError::PaygMalformed),
    };
    Ok(Balance {
        usage: view.usage.filter(|value| value.is_finite()),
        reset: view.reset.and_then(reset_day),
        payg,
    })
}
