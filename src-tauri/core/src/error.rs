use serde::Serialize;

pub type AppResult<T> = Result<T, AppError>;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum ErrorCode {
    Storage,
    IncompatibleDatabase,
    Internal,
    InvalidName,
    InvalidPath,
    AlreadyExists,
    NotFound,
    PermissionDenied,
    Io,
    InvalidManifest,
    NoProject,
    UnsupportedEntry,
    FileTooLarge,
    NotText,
    UnknownCommand,
    InvalidCommand,
}

#[derive(Debug, Clone, Copy, Serialize)]
pub struct AppError {
    pub code: ErrorCode,
}

impl From<ErrorCode> for AppError {
    fn from(code: ErrorCode) -> Self {
        Self { code }
    }
}

impl From<std::io::Error> for AppError {
    fn from(error: std::io::Error) -> Self {
        use std::io::ErrorKind;
        match error.kind() {
            ErrorKind::NotFound => ErrorCode::NotFound,
            ErrorKind::PermissionDenied => ErrorCode::PermissionDenied,
            ErrorKind::AlreadyExists => ErrorCode::AlreadyExists,
            _ => ErrorCode::Io,
        }
        .into()
    }
}

impl From<rusqlite::Error> for AppError {
    fn from(_: rusqlite::Error) -> Self {
        ErrorCode::Storage.into()
    }
}

impl std::fmt::Display for AppError {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(formatter, "{:?}", self.code)
    }
}

impl std::error::Error for AppError {}
