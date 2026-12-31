pub struct BudgetView<'a> {
    pub usage: Option<f64>,
    pub reset: Option<&'a str>,
    pub payg: Option<bool>,
}

pub struct Balance {
    pub usage: Option<f64>,
    pub reset: Option<String>,
    pub payg: Option<bool>,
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

pub fn reading_of(view: BudgetView<'_>) -> Balance {
    Balance {
        usage: view.usage.filter(|value| value.is_finite()),
        reset: view.reset.and_then(reset_day),
        payg: view.payg,
    }
}
