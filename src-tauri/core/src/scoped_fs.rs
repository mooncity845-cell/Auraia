use crate::{AppResult, ErrorCode};
use cap_fs_ext::{DirExt, FollowSymlinks, MetadataExt, OpenOptionsFollowExt};
use cap_std::{
    ambient_authority,
    fs::{Dir, Metadata, OpenOptions},
};
use serde::Serialize;
use std::{
    io::Read,
    path::{Path, PathBuf},
};

const MAX_ENTRIES: usize = 500;
pub(crate) const MAX_FILE_BYTES: u64 = 128 * 1024;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum EntryKind {
    Directory,
    File,
    Unavailable,
}

#[derive(Debug, Serialize)]
pub struct Entry {
    pub name: String,
    pub kind: EntryKind,
}

#[derive(Debug, Serialize)]
pub struct DirectoryListing {
    pub path: String,
    pub entries: Vec<Entry>,
    pub truncated: bool,
}

#[derive(Debug, Serialize)]
pub struct FilePreview {
    pub path: String,
    pub content: String,
}

pub(crate) struct ProjectDir(Dir);

impl From<Dir> for ProjectDir {
    fn from(directory: Dir) -> Self {
        Self(directory)
    }
}

impl ProjectDir {
    pub fn open(root: &Path) -> AppResult<Self> {
        Ok(Self(Dir::open_ambient_dir(root, ambient_authority())?))
    }

    fn directory(&self, path: &str) -> AppResult<Dir> {
        let mut dir = self.0.try_clone()?;
        for component in path.split('/').filter(|part| !part.is_empty()) {
            let metadata = dir.symlink_metadata(component)?;
            if !metadata.is_dir() || has_reparse_point(&metadata) {
                return Err(ErrorCode::UnsupportedEntry.into());
            }
            dir = dir.open_dir_nofollow(component)?;
        }
        Ok(dir)
    }

    pub fn list(&self, path: &str) -> AppResult<DirectoryListing> {
        let path = resolve("", path)?;
        let dir = self.directory(&path)?;
        let mut listing = DirectoryListing {
            path,
            entries: Vec::new(),
            truncated: false,
        };
        for (index, item) in dir.entries()?.enumerate() {
            if index == MAX_ENTRIES {
                listing.truncated = true;
                break;
            }
            let item = item?;
            let Ok(name) = item.file_name().into_string() else {
                listing.truncated = true;
                continue;
            };
            let kind = if !valid_component(&name) {
                EntryKind::Unavailable
            } else {
                let t = item.file_type()?;
                if t.is_dir() {
                    EntryKind::Directory
                } else if t.is_file() {
                    EntryKind::File
                } else {
                    EntryKind::Unavailable
                }
            };
            listing.entries.push(Entry { name, kind });
        }
        listing.entries.sort_by(|a, b| {
            (b.kind == EntryKind::Directory)
                .cmp(&(a.kind == EntryKind::Directory))
                .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
                .then_with(|| a.name.cmp(&b.name))
        });
        Ok(listing)
    }

    pub fn ensure_dir(&self, path: &str) -> AppResult<()> {
        self.directory(path).map(|_| ())
    }

    pub fn read(&self, path: &str) -> AppResult<FilePreview> {
        let path = resolve("", path)?;
        if path.is_empty() {
            return Err(ErrorCode::InvalidPath.into());
        }
        let (parent, name) = path.rsplit_once('/').unwrap_or(("", path.as_str()));
        let dir = self.directory(parent)?;
        let metadata = dir.symlink_metadata(name)?;
        if !metadata.is_file() || has_reparse_point(&metadata) {
            return Err(ErrorCode::UnsupportedEntry.into());
        }
        if metadata.len() > MAX_FILE_BYTES {
            return Err(ErrorCode::FileTooLarge.into());
        }
        let mut options = OpenOptions::new();
        options.read(true).follow(FollowSymlinks::No);
        #[cfg(unix)]
        {
            use cap_std::fs::OpenOptionsExt;
            options.custom_flags(libc::O_NONBLOCK);
        }
        let file = dir.open_with(name, &options)?;
        let opened = file.metadata()?;
        if !opened.is_file() || has_reparse_point(&opened) || opened.nlink() != 1 {
            return Err(ErrorCode::UnsupportedEntry.into());
        }
        let mut bytes = Vec::new();
        file.take(MAX_FILE_BYTES + 1).read_to_end(&mut bytes)?;
        if bytes.len() as u64 > MAX_FILE_BYTES {
            return Err(ErrorCode::FileTooLarge.into());
        }
        let content = String::from_utf8(bytes).map_err(|_| ErrorCode::NotText)?;
        if content
            .chars()
            .any(|c| c.is_control() && !matches!(c, '\n' | '\r' | '\t'))
        {
            return Err(ErrorCode::NotText.into());
        }
        Ok(FilePreview { path, content })
    }
}

#[cfg(windows)]
fn has_reparse_point(metadata: &Metadata) -> bool {
    use cap_std::fs::MetadataExt;
    const FILE_ATTRIBUTE_REPARSE_POINT: u32 = 0x400;
    metadata.file_attributes() & FILE_ATTRIBUTE_REPARSE_POINT != 0
}

#[cfg(not(windows))]
fn has_reparse_point(_: &Metadata) -> bool {
    false
}

/// Project-relative paths use only '/' on every platform, including Windows.
pub(crate) fn resolve(base: &str, relative: &str) -> AppResult<String> {
    if relative.starts_with('/') || relative.len() > 4096 {
        return Err(ErrorCode::InvalidPath.into());
    }
    let mut parts: Vec<_> = base.split('/').filter(|p| !p.is_empty()).collect();
    for part in relative.split('/') {
        match part {
            "" | "." => {}
            ".." => {
                if parts.pop().is_none() {
                    return Err(ErrorCode::InvalidPath.into());
                }
            }
            name if valid_component(name) => parts.push(name),
            _ => return Err(ErrorCode::InvalidPath.into()),
        }
    }
    let normalized = parts.join("/");
    if normalized.len() > 4096 {
        return Err(ErrorCode::InvalidPath.into());
    }
    Ok(normalized)
}

pub(crate) fn valid_component(name: &str) -> bool {
    if name.is_empty()
        || name == "."
        || name == ".."
        || name.ends_with([' ', '.'])
        || name.encode_utf16().count() > 255
        || name.chars().any(|c| {
            c.is_control() || matches!(c, '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*')
        })
    {
        return false;
    }
    let stem = name
        .split('.')
        .next()
        .unwrap_or("")
        .trim_end()
        .to_ascii_uppercase();
    let reserved = ["CON", "PRN", "AUX", "NUL", "CONIN$", "CONOUT$"];
    !reserved.contains(&stem.as_str())
        && !["COM", "LPT"].iter().any(|prefix| {
            stem.strip_prefix(prefix).is_some_and(|suffix| {
                matches!(
                    suffix,
                    "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "¹" | "²" | "³"
                )
            })
        })
}

pub(crate) fn selected_directory(path: &Path) -> AppResult<PathBuf> {
    let path = path.canonicalize()?;
    if !path.is_dir() || path.to_str().is_none() {
        return Err(ErrorCode::InvalidPath.into());
    }
    Ok(path)
}
