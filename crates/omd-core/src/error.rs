use std::fmt;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ErrorKind {
    /// The input text is not a supported expression.
    Parse,
    /// The request is well-formed but asks for something outside the supported domain.
    Unsupported,
    /// A required value (such as a parameter) was not supplied, or a field is invalid.
    Invalid,
    /// The computation hit its evaluation, size or depth budget.
    Budget,
    /// The mathematics is undefined here (for example a non-finite integrand).
    Undefined,
}

impl ErrorKind {
    pub fn as_str(self) -> &'static str {
        match self {
            ErrorKind::Parse => "parse",
            ErrorKind::Unsupported => "unsupported",
            ErrorKind::Invalid => "invalid",
            ErrorKind::Budget => "budget",
            ErrorKind::Undefined => "undefined",
        }
    }
}

/// Spans count Unicode scalar values (not bytes, not UTF-16 units), end-exclusive.
#[derive(Clone, Debug, PartialEq)]
pub struct Error {
    pub kind: ErrorKind,
    pub message: String,
    pub span: Option<(usize, usize)>,
}

impl Error {
    pub fn new(kind: ErrorKind, message: impl Into<String>) -> Error {
        Error {
            kind,
            message: message.into(),
            span: None,
        }
    }
    pub fn parse(message: impl Into<String>, span: (usize, usize)) -> Error {
        Error {
            kind: ErrorKind::Parse,
            message: message.into(),
            span: Some(span),
        }
    }
    pub fn invalid(message: impl Into<String>) -> Error {
        Error::new(ErrorKind::Invalid, message)
    }
    pub fn budget(message: impl Into<String>) -> Error {
        Error::new(ErrorKind::Budget, message)
    }
    pub fn undefined(message: impl Into<String>) -> Error {
        Error::new(ErrorKind::Undefined, message)
    }
}

impl fmt::Display for Error {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}: {}", self.kind.as_str(), self.message)
    }
}

impl std::error::Error for Error {}

pub type Result<T> = std::result::Result<T, Error>;
