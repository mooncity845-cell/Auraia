mod error;
mod projects;
mod scoped_fs;
mod storage;
mod terminal;

pub use error::{AppError, AppResult, ErrorCode};
pub use projects::{Bootstrap, Service};
pub use scoped_fs::{DirectoryListing, FilePreview};
pub use storage::{Language, Project, Settings, Theme};
pub use terminal::TerminalReply;

pub mod adapters;
