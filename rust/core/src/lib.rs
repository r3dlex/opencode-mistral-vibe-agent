pub mod allowance;
pub mod budget;

pub mod identity;

pub const DEFAULT_LIMIT: i64 = 2_000;
pub const DEFAULT_TAIL_LIMIT: i64 = 8 * 1024;

const REDACTED: &[u16] = &[
    0x005b, 0x0072, 0x0065, 0x0064, 0x0061, 0x0063, 0x0074, 0x0065, 0x0064, 0x005d,
];
const ELLIPSIS: u16 = 0x2026;
const KEYWORDS: &[&[u8]] = &[b"bearer", b"token", b"key", b"secret", b"password"];

struct Match {
    start: usize,
    end: usize,
    replacement: Vec<u16>,
}

fn is_word(unit: u16) -> bool {
    unit == 0x005f
        || (0x0030..=0x0039).contains(&unit)
        || (0x0041..=0x005a).contains(&unit)
        || (0x0061..=0x007a).contains(&unit)
}

fn is_token(unit: u16) -> bool {
    is_word(unit) || matches!(unit, 0x002b | 0x002d | 0x002f | 0x003d)
}

fn is_keyed_tail(unit: u16) -> bool {
    is_word(unit) || unit == 0x002d
}

fn is_whitespace(unit: u16) -> bool {
    matches!(
        unit,
        0x0009..=0x000d
            | 0x0020
            | 0x00a0
            | 0x1680
            | 0x2000..=0x200a
            | 0x2028
            | 0x2029
            | 0x202f
            | 0x205f
            | 0x3000
            | 0xfeff
    )
}

fn is_control(unit: u16) -> bool {
    matches!(
        unit,
        0x0000..=0x0008 | 0x000b | 0x000c | 0x000e..=0x001f | 0x007f
    )
}

fn ascii_upper(unit: u16) -> u16 {
    if (0x0061..=0x007a).contains(&unit) {
        unit - 0x20
    } else {
        unit
    }
}

fn equal_ascii_case(left: u16, right: u16) -> bool {
    left == right || (left <= 0x007f && right <= 0x007f && ascii_upper(left) == ascii_upper(right))
}

fn literal_at(input: &[u16], start: usize, literal: &[u8]) -> bool {
    if literal.len() > input.len().saturating_sub(start) {
        return false;
    }
    input[start..start + literal.len()]
        .iter()
        .zip(literal)
        .all(|(left, right)| equal_ascii_case(*left, u16::from(*right)))
}

fn ends_with_keyword(input: &[u16]) -> bool {
    KEYWORDS.iter().any(|keyword| {
        keyword.len() <= input.len() && literal_at(input, input.len() - keyword.len(), keyword)
    })
}

fn word_boundary(input: &[u16], start: usize) -> bool {
    let current = start < input.len() && is_word(input[start]);
    let previous = start > 0 && is_word(input[start - 1]);
    current != previous
}

fn skip_whitespace(input: &[u16], mut cursor: usize) -> usize {
    while cursor < input.len() && is_whitespace(input[cursor]) {
        cursor += 1;
    }
    cursor
}

fn replacement(text: &str) -> Vec<u16> {
    text.encode_utf16().collect()
}

fn replace_matches(input: &[u16], matcher: fn(&[u16], usize) -> Option<Match>) -> Vec<u16> {
    let mut output = Vec::with_capacity(input.len());
    let mut cursor = 0;
    let mut search = 0;
    while search < input.len() {
        let mut found = None;
        for start in search..input.len() {
            if let Some(candidate) = matcher(input, start) {
                found = Some(candidate);
                break;
            }
        }
        let Some(found) = found else {
            break;
        };
        output.extend_from_slice(&input[cursor..found.start]);
        output.extend_from_slice(&found.replacement);
        cursor = found.end;
        search = found.end;
    }
    output.extend_from_slice(&input[cursor..]);
    output
}

fn match_json(input: &[u16], start: usize) -> Option<Match> {
    if input.get(start) != Some(&0x0022) {
        return None;
    }
    let name_start = start + 1;
    let mut cursor = name_start;
    while cursor < input.len() && is_word(input[cursor]) {
        cursor += 1;
    }
    if cursor >= input.len()
        || input[cursor] != 0x0022
        || !ends_with_keyword(&input[name_start..cursor])
    {
        return None;
    }
    let name_end = cursor;
    cursor = skip_whitespace(input, cursor + 1);
    if input.get(cursor) != Some(&0x003a) {
        return None;
    }
    cursor = skip_whitespace(input, cursor + 1);
    if input.get(cursor) != Some(&0x0022) {
        return None;
    }
    cursor += 1;
    while cursor < input.len() && input[cursor] != 0x0022 {
        cursor += 1;
    }
    if cursor >= input.len() {
        return None;
    }
    let end = cursor + 1;
    let mut replacement = Vec::new();
    replacement.push(0x0022);
    replacement.extend_from_slice(&input[name_start..name_end]);
    replacement.extend_from_slice(&[0x0022, 0x003a, 0x0020, 0x0022]);
    replacement.extend_from_slice(REDACTED);
    replacement.push(0x0022);
    Some(Match {
        start,
        end,
        replacement,
    })
}

fn match_url(input: &[u16], start: usize) -> Option<Match> {
    if start + 1 >= input.len() || input[start] != 0x002f || input[start + 1] != 0x002f {
        return None;
    }
    let mut cursor = start + 2;
    let user_start = cursor;
    while cursor < input.len()
        && !is_whitespace(input[cursor])
        && !matches!(input[cursor], 0x003a | 0x002f | 0x0040)
    {
        cursor += 1;
    }
    if cursor == user_start || input.get(cursor) != Some(&0x003a) {
        return None;
    }
    cursor += 1;
    let password_start = cursor;
    while cursor < input.len()
        && !is_whitespace(input[cursor])
        && !matches!(input[cursor], 0x002f | 0x0040)
    {
        cursor += 1;
    }
    if cursor == password_start || input.get(cursor) != Some(&0x0040) {
        return None;
    }
    Some(Match {
        start,
        end: cursor + 1,
        replacement: replacement("//[redacted]@"),
    })
}

fn name_end(input: &[u16], start: usize) -> Option<usize> {
    if start >= input.len() || !is_word(input[start]) {
        return None;
    }
    let mut cursor = start;
    while cursor < input.len() && is_word(input[cursor]) {
        cursor += 1;
    }
    ends_with_keyword(&input[start..cursor]).then_some(cursor)
}

fn bearer_value_end(input: &[u16], mut cursor: usize) -> Option<usize> {
    let start = cursor;
    while cursor < input.len()
        && !is_whitespace(input[cursor])
        && !matches!(input[cursor], 0x002c | 0x003b)
    {
        cursor += 1;
    }
    (cursor > start).then_some(cursor)
}

fn bearer_colon_separator(input: &[u16], name_end: usize) -> Option<usize> {
    let cursor = skip_whitespace(input, name_end);
    if cursor >= input.len() || !matches!(input[cursor], 0x003a | 0x003d) {
        return None;
    }
    Some(skip_whitespace(input, cursor + 1))
}

fn bearer_space_separator(input: &[u16], name_end: usize) -> Option<usize> {
    if name_end >= input.len() || !is_whitespace(input[name_end]) {
        return None;
    }
    Some(skip_whitespace(input, name_end))
}

fn match_bearer(input: &[u16], start: usize) -> Option<Match> {
    if !word_boundary(input, start) {
        return None;
    }
    let name_end = name_end(input, start)?;
    for separator in [
        bearer_colon_separator(input, name_end),
        bearer_space_separator(input, name_end),
    ]
    .into_iter()
    .flatten()
    {
        if let Some(end) = bearer_value_end(input, separator) {
            let mut replacement = Vec::new();
            replacement.extend_from_slice(&input[start..name_end]);
            replacement.extend_from_slice(&input[name_end..separator]);
            replacement.extend_from_slice(REDACTED);
            return Some(Match {
                start,
                end,
                replacement,
            });
        }
    }
    None
}

fn api_prefix_end(input: &[u16], start: usize) -> Option<usize> {
    if !literal_at(input, start, b"api") {
        return None;
    }
    let after_api = start + 3;
    if after_api < input.len() && matches!(input[after_api], 0x005f | 0x002d) {
        let key_start = after_api + 1;
        if literal_at(input, key_start, b"key") {
            return Some(key_start + 3);
        }
    }
    literal_at(input, after_api, b"key").then_some(after_api + 3)
}

fn match_keyed(input: &[u16], start: usize) -> Option<Match> {
    if !word_boundary(input, start) {
        return None;
    }
    let prefix_end = if literal_at(input, start, b"sk") || literal_at(input, start, b"pk") {
        start + 2
    } else {
        api_prefix_end(input, start)?
    };
    if prefix_end >= input.len() || !matches!(input[prefix_end], 0x005f | 0x002d) {
        return None;
    }
    let tail_start = prefix_end + 1;
    let mut end = tail_start;
    while end < input.len() && is_keyed_tail(input[end]) {
        end += 1;
    }
    if end - tail_start < 8 {
        return None;
    }
    Some(Match {
        start,
        end,
        replacement: replacement("[redacted]"),
    })
}

fn match_token(input: &[u16], start: usize) -> Option<Match> {
    if start >= input.len() || !is_token(input[start]) {
        return None;
    }
    let mut end = start + 1;
    while end < input.len() && is_token(input[end]) {
        end += 1;
    }
    if end - start < 32 {
        return None;
    }
    Some(Match {
        start,
        end,
        replacement: replacement("[redacted]"),
    })
}

fn cap(mut text: Vec<u16>, limit: i64) -> Vec<u16> {
    let size = if limit > 0 { limit } else { DEFAULT_LIMIT };
    let keep = usize::try_from(size).unwrap_or(usize::MAX);
    if text.len() > keep {
        text.truncate(keep);
        text.push(ELLIPSIS);
    }
    text
}

pub fn sanitize_utf16(input: &[u16], limit: i64) -> Vec<u16> {
    let controls = input
        .iter()
        .copied()
        .filter(|unit| !is_control(*unit))
        .collect::<Vec<_>>();
    let json = replace_matches(&controls, match_json);
    let url = replace_matches(&json, match_url);
    let bearer = replace_matches(&url, match_bearer);
    let keyed = replace_matches(&bearer, match_keyed);
    let token = replace_matches(&keyed, match_token);
    cap(token, limit)
}

pub struct Tail {
    text: Vec<u16>,
    limit: i64,
}

impl Default for Tail {
    fn default() -> Self {
        Self::new(DEFAULT_TAIL_LIMIT)
    }
}

impl Tail {
    pub fn new(limit: i64) -> Self {
        Self {
            text: Vec::new(),
            limit,
        }
    }

    pub fn push_utf16(&mut self, chunk: &[u16]) {
        self.text.extend_from_slice(chunk);
        let length = self.text.len() as i128;
        if length > i128::from(self.limit) {
            let start = (length - i128::from(self.limit)).clamp(0, length) as usize;
            self.text = self.text.split_off(start);
        }
    }

    pub fn read_utf16(&self, cap: i64) -> Vec<u16> {
        let mut start = 0;
        while start < self.text.len() && is_whitespace(self.text[start]) {
            start += 1;
        }
        let mut end = self.text.len();
        while end > start && is_whitespace(self.text[end - 1]) {
            end -= 1;
        }
        if start == end {
            Vec::new()
        } else {
            sanitize_utf16(&self.text[start..end], cap)
        }
    }
}
