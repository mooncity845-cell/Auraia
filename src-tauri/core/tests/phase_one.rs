use auraia_core::{ErrorCode, Language, Service, Settings, Theme};
use rusqlite::Connection;
use serde_json::Value;
use std::{fs, path::Path};
use tempfile::{tempdir, TempDir};

fn service() -> (TempDir, Service) {
    let area = tempdir().unwrap();
    let service = Service::open(&area.path().join("test.sqlite3")).unwrap();
    (area, service)
}

#[test]
fn settings_persist_across_connections_with_valid_defaults() {
    let (area, first) = service();
    assert_eq!(first.bootstrap().unwrap().settings, Settings::default());
    let saved = Settings {
        language: Language::En,
        theme: Theme::System,
    };
    assert_eq!(first.save_settings(saved).unwrap(), saved);
    drop(first);
    let reopened = Service::open(&area.path().join("test.sqlite3")).unwrap();
    assert_eq!(reopened.bootstrap().unwrap().settings, saved);
}

#[test]
fn future_database_schema_is_preserved_and_refused() {
    let area = tempdir().unwrap();
    let db = area.path().join("future.sqlite");
    let connection = Connection::open(&db).unwrap();
    connection.pragma_update(None, "user_version", 23).unwrap();
    assert_eq!(
        Service::open(&db).err().unwrap().code,
        ErrorCode::IncompatibleDatabase
    );
    let version = connection
        .pragma_query_value(None, "user_version", |row| row.get::<_, i64>(0))
        .unwrap();
    assert_eq!(version, 23);
}

#[test]
fn creation_writes_portable_manifest_and_refuses_overwrite() {
    let (area, service) = service();
    let project = service.create_project(area.path(), " Île Roblox ").unwrap();
    let root = area.path().join("Île Roblox");
    let manifest = root.join("auraia.project.json");
    let original = fs::read(&manifest).unwrap();
    let metadata: Value = serde_json::from_slice(&original).unwrap();
    assert_eq!(metadata["name"], "Île Roblox");
    assert_eq!(metadata["schemaVersion"], 1);
    assert_eq!(
        service
            .create_project(area.path(), "Île Roblox")
            .unwrap_err()
            .code,
        ErrorCode::AlreadyExists
    );
    assert_eq!(fs::read(manifest).unwrap(), original);
    assert_eq!(service.bootstrap().unwrap().projects, [project]);
}

#[test]
fn invalid_windows_names_cannot_create_project_directories() {
    let (area, service) = service();
    let long = "🚀".repeat(41);
    for name in [
        "", ".", "..", "aux.txt", "COM¹", "a.", "a/b", r"a\b", "z:one", "a\nb", &long,
    ] {
        assert_eq!(
            service.create_project(area.path(), name).unwrap_err().code,
            ErrorCode::InvalidName,
            "{name}"
        );
    }
    assert!(service.bootstrap().unwrap().projects.is_empty());
}

#[test]
fn opening_existing_folders_is_non_mutating_and_updates_recency() {
    let (area, service) = service();
    let existing = area.path().join("Existing");
    fs::create_dir(&existing).unwrap();
    let imported = service.open_project(&existing).unwrap();
    assert_eq!(imported.name, "Existing");
    assert_eq!(fs::read_dir(&existing).unwrap().count(), 0);
    let second = service.create_project(area.path(), "Second").unwrap();
    assert_eq!(service.bootstrap().unwrap().projects[0].id, second.id);
    let recent = service.open_recent(imported.id).unwrap();
    assert_eq!(recent.id, imported.id);
    assert_eq!(service.bootstrap().unwrap().projects[0], recent);
    fs::remove_dir(&existing).unwrap();
    assert_eq!(
        service.open_recent(imported.id).unwrap_err().code,
        ErrorCode::NotFound
    );
}

#[test]
fn invalid_project_manifest_does_not_replace_active_project() {
    let (area, service) = service();
    let project = service.create_project(area.path(), "Valid").unwrap();
    let invalid = area.path().join("Invalid");
    fs::create_dir(&invalid).unwrap();
    fs::write(
        invalid.join("auraia.project.json"),
        r#"{"schemaVersion":2,"name":"Invalid"}"#,
    )
    .unwrap();
    assert_eq!(
        service.open_project(&invalid).unwrap_err().code,
        ErrorCode::InvalidManifest
    );
    assert!(service.list_files(project.id, "").is_ok());
    assert_eq!(service.bootstrap().unwrap().projects.len(), 1);
}

#[test]
fn project_switch_revokes_the_previous_workspace() {
    let (area, service) = service();
    let first = service.create_project(area.path(), "First").unwrap();
    let second = service.create_project(area.path(), "Second").unwrap();
    assert_eq!(
        service.list_files(first.id, "").unwrap_err().code,
        ErrorCode::NoProject
    );
    assert_eq!(
        service.run_terminal(first.id, "", "pwd").unwrap_err().code,
        ErrorCode::NoProject
    );
    assert!(service.list_files(second.id, "").is_ok());
}

#[test]
fn explorer_reads_utf8_and_rejects_out_of_scope_or_large_files() {
    let (area, service) = service();
    let project = service.create_project(area.path(), "Test").unwrap();
    let root = area.path().join("Test");
    fs::create_dir(root.join("src")).unwrap();
    fs::write(root.join("src/lumière.luau"), "return 'été'").unwrap();
    fs::write(root.join("binary.bin"), [0u8, 159]).unwrap();
    fs::write(root.join("huge.txt"), vec![b'a'; 128 * 1024 + 1]).unwrap();
    let listing = service.list_files(project.id, "").unwrap();
    assert_eq!(listing.entries[0].name, "src");
    assert_eq!(
        service
            .read_file(project.id, "src/lumière.luau")
            .unwrap()
            .content,
        "return 'été'"
    );
    assert_eq!(
        service
            .read_file(project.id, "binary.bin")
            .unwrap_err()
            .code,
        ErrorCode::NotText
    );
    assert_eq!(
        service.read_file(project.id, "huge.txt").unwrap_err().code,
        ErrorCode::FileTooLarge
    );
    for path in [
        "../test.sqlite3",
        "/etc/passwd",
        "C:/Windows",
        r"\\server\share",
        "auraia.project.json:secret",
    ] {
        assert_eq!(
            service.read_file(project.id, path).unwrap_err().code,
            ErrorCode::InvalidPath,
            "{path}"
        );
    }
}

#[test]
fn terminal_executes_only_its_read_only_commands() {
    let (area, service) = service();
    let project = service.create_project(area.path(), "Terminal").unwrap();
    let root = Path::new(&project.path);
    fs::create_dir(root.join("nested")).unwrap();
    fs::write(
        root.join("nested/game plan.txt"),
        "A bridge between two islands",
    )
    .unwrap();
    let run = |cwd, input| service.run_terminal(project.id, cwd, input);
    let cwd = run("", "cd nested").unwrap().cwd;
    assert_eq!(cwd, "nested");
    assert_eq!(run(&cwd, "pwd").unwrap().output, "/nested");
    assert_eq!(run(&cwd, "ls").unwrap().output, "game plan.txt");
    assert_eq!(
        run(&cwd, "cat \"game plan.txt\"").unwrap().output,
        "A bridge between two islands"
    );
    assert_eq!(run(&cwd, "cd ..").unwrap().cwd, "");
    assert_eq!(run(&cwd, "cd").unwrap().cwd, "");
    assert!(run(&cwd, "clear").unwrap().clear);
    assert!(run(&cwd, "help").unwrap().output.contains("cat <path>"));
    assert_eq!(run("", "cd ..").unwrap_err().code, ErrorCode::InvalidPath);
    assert_eq!(
        run("", "pwd > written").unwrap_err().code,
        ErrorCode::InvalidCommand
    );
    assert_eq!(
        run("", "echo test").unwrap_err().code,
        ErrorCode::UnknownCommand
    );
    assert_eq!(
        run("", "cmd.exe").unwrap_err().code,
        ErrorCode::UnknownCommand
    );
    assert!(!root.join("written").exists());
}

#[cfg(unix)]
#[test]
fn embedded_symlinks_are_unavailable_even_when_their_target_is_inside() {
    use std::os::unix::fs::symlink;
    let (area, service) = service();
    let project = service.create_project(area.path(), "Links").unwrap();
    let root = Path::new(&project.path);
    fs::write(area.path().join("outside.txt"), "private").unwrap();
    symlink(area.path(), root.join("outside-dir")).unwrap();
    symlink(area.path().join("outside.txt"), root.join("outside.txt")).unwrap();
    symlink(root.join("auraia.project.json"), root.join("internal-link")).unwrap();
    assert_eq!(
        service
            .list_files(project.id, "outside-dir")
            .unwrap_err()
            .code,
        ErrorCode::UnsupportedEntry
    );
    assert_eq!(
        service
            .read_file(project.id, "outside.txt")
            .unwrap_err()
            .code,
        ErrorCode::UnsupportedEntry
    );
    assert_eq!(
        service
            .read_file(project.id, "internal-link")
            .unwrap_err()
            .code,
        ErrorCode::UnsupportedEntry
    );
}

#[test]
fn very_large_directories_produce_a_bounded_listing() {
    let (area, service) = service();
    let project = service.create_project(area.path(), "Many").unwrap();
    let root = Path::new(&project.path);
    for index in 0..510 {
        fs::write(root.join(format!("{index}.txt")), "").unwrap();
    }
    let listing = service.list_files(project.id, "").unwrap();
    assert_eq!(listing.entries.len(), 500);
    assert!(listing.truncated);
}

#[test]
fn files_with_multiple_hard_links_are_refused() {
    let (area, service) = service();
    let project = service.create_project(area.path(), "Links").unwrap();
    let external = area.path().join("outside.txt");
    fs::write(&external, "private").unwrap();
    fs::hard_link(external, Path::new(&project.path).join("hard-link.txt")).unwrap();
    assert_eq!(
        service
            .read_file(project.id, "hard-link.txt")
            .unwrap_err()
            .code,
        ErrorCode::UnsupportedEntry
    );
}
