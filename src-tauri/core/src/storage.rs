use crate::{AppResult, ErrorCode};
use rusqlite::{params, Connection, OptionalExtension, TransactionBehavior};
use serde::{Deserialize, Serialize};
use std::path::Path;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

const SCHEMA_VERSION: i64 = 1;

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Language {
    #[default]
    Fr,
    En,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Theme {
    #[default]
    Dark,
    Light,
    System,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Settings {
    pub language: Language,
    pub theme: Theme,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Project {
    pub id: i64,
    pub name: String,
    pub path: String,
    pub opened_at: i64,
}

pub(crate) struct Store(Connection);

impl Store {
    pub fn open(path: &Path) -> AppResult<Self> {
        let mut connection = Connection::open(path)?;
        connection.busy_timeout(Duration::from_secs(3))?;
        let migration = connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
        let version: i64 = migration.pragma_query_value(None, "user_version", |row| row.get(0))?;
        match version {
            0 => migration.execute_batch(
                "CREATE TABLE settings (
                    id INTEGER PRIMARY KEY CHECK(id = 1),
                    language TEXT NOT NULL CHECK(language IN ('fr', 'en')),
                    theme TEXT NOT NULL CHECK(theme IN ('dark', 'light', 'system'))
                );
                INSERT INTO settings VALUES (1, 'fr', 'dark');
                CREATE TABLE projects (
                    id INTEGER PRIMARY KEY,
                    path TEXT NOT NULL UNIQUE,
                    name TEXT NOT NULL,
                    opened_at INTEGER NOT NULL
                );
                CREATE INDEX projects_recency ON projects (opened_at DESC, id DESC);
                PRAGMA user_version = 1;",
            )?,
            SCHEMA_VERSION => {}
            _ => return Err(ErrorCode::IncompatibleDatabase.into()),
        }
        migration.commit()?;
        Ok(Self(connection))
    }

    pub fn settings(&self) -> AppResult<Settings> {
        let settings = self.0.query_row(
            "SELECT language, theme FROM settings WHERE id = 1",
            [],
            |row| {
                let language: String = row.get(0)?;
                let theme: String = row.get(1)?;
                Ok((language, theme))
            },
        )?;
        let language = match settings.0.as_str() {
            "fr" => Language::Fr,
            "en" => Language::En,
            _ => return Err(ErrorCode::Storage.into()),
        };
        let theme = match settings.1.as_str() {
            "dark" => Theme::Dark,
            "light" => Theme::Light,
            "system" => Theme::System,
            _ => return Err(ErrorCode::Storage.into()),
        };
        Ok(Settings { language, theme })
    }

    pub fn save_settings(&self, settings: Settings) -> AppResult<Settings> {
        let language = match settings.language {
            Language::Fr => "fr",
            Language::En => "en",
        };
        let theme = match settings.theme {
            Theme::Dark => "dark",
            Theme::Light => "light",
            Theme::System => "system",
        };
        if self.0.execute(
            "UPDATE settings SET language = ?1, theme = ?2 WHERE id = 1",
            params![language, theme],
        )? != 1
        {
            return Err(ErrorCode::Storage.into());
        }
        Ok(settings)
    }

    pub fn touch(&self, path: &str, name: &str) -> AppResult<Project> {
        let now = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis() as i64;
        Ok(self.0.query_row(
            "INSERT INTO projects (path, name, opened_at)
             VALUES (?1, ?2, MAX(?3, COALESCE((SELECT MAX(opened_at) + 1 FROM projects), ?3)))
             ON CONFLICT(path) DO UPDATE SET name = excluded.name, opened_at = excluded.opened_at
             RETURNING id, name, path, opened_at",
            params![path, name, now],
            read_project,
        )?)
    }

    pub fn recent(&self) -> AppResult<Vec<Project>> {
        let mut statement = self.0.prepare(
            "SELECT id, name, path, opened_at FROM projects ORDER BY opened_at DESC, id DESC LIMIT 100",
        )?;
        let projects = statement
            .query_map([], read_project)?
            .collect::<Result<_, _>>()?;
        Ok(projects)
    }

    pub fn project(&self, id: i64) -> AppResult<Project> {
        self.0
            .query_row(
                "SELECT id, name, path, opened_at FROM projects WHERE id = ?1",
                [id],
                read_project,
            )
            .optional()?
            .ok_or_else(|| ErrorCode::NotFound.into())
    }
}

fn read_project(row: &rusqlite::Row<'_>) -> rusqlite::Result<Project> {
    Ok(Project {
        id: row.get(0)?,
        name: row.get(1)?,
        path: row.get(2)?,
        opened_at: row.get(3)?,
    })
}
