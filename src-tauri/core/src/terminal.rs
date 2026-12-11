use crate::{
    scoped_fs::{resolve, EntryKind, ProjectDir},
    AppResult, ErrorCode,
};
use serde::Serialize;

#[derive(Debug, Serialize)]
pub struct TerminalReply {
    pub cwd: String,
    pub output: String,
    pub clear: bool,
    pub truncated: bool,
}

pub(crate) fn run(dir: &ProjectDir, cwd: &str, input: &str) -> AppResult<TerminalReply> {
    if input.len() > 4096 || input.chars().any(|c| c.is_control() && c != '\t') {
        return Err(ErrorCode::InvalidCommand.into());
    }
    let mut cwd = resolve("", cwd)?;
    dir.ensure_dir(&cwd)?;
    let line = input.trim();
    let (command, argument) = line
        .split_once(char::is_whitespace)
        .map_or((line, ""), |(cmd, arg)| (cmd, arg.trim()));
    let mut truncated = false;
    let output = match command {
        "" => String::new(),
        "help" if argument.is_empty() => {
            "help\npwd\nls [path]\ncd [path]\ncat <path>\nclear".to_owned()
        }
        "pwd" if argument.is_empty() => format!("/{cwd}"),
        "ls" => {
            let listing = dir.list(&resolve(&cwd, argument_path(argument)?)?)?;
            truncated = listing.truncated;
            listing
                .entries
                .into_iter()
                .map(|entry| match entry.kind {
                    EntryKind::Directory => format!("{}/", entry.name),
                    EntryKind::File => entry.name,
                    EntryKind::Unavailable => format!("× {}", entry.name.escape_debug()),
                })
                .collect::<Vec<_>>()
                .join("\n")
        }
        "cd" => {
            cwd = if argument.is_empty() {
                String::new()
            } else {
                resolve(&cwd, argument_path(argument)?)?
            };
            dir.ensure_dir(&cwd)?;
            String::new()
        }
        "cat" if !argument.is_empty() => {
            dir.read(&resolve(&cwd, argument_path(argument)?)?)?.content
        }
        "clear" if argument.is_empty() => String::new(),
        "help" | "pwd" | "cat" | "clear" => return Err(ErrorCode::InvalidCommand.into()),
        _ => return Err(ErrorCode::UnknownCommand.into()),
    };
    Ok(TerminalReply {
        cwd,
        output,
        clear: command == "clear",
        truncated,
    })
}

fn argument_path(argument: &str) -> AppResult<&str> {
    if let Some(quote) = argument.chars().next().filter(|c| matches!(c, '"' | '\'')) {
        return argument[1..]
            .strip_suffix(quote)
            .ok_or_else(|| ErrorCode::InvalidCommand.into());
    }
    Ok(argument)
}
