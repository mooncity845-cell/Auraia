fn main() {
    let manifest = tauri_build::AppManifest::new().commands(&[
        "bootstrap",
        "save_settings",
        "create_project",
        "open_project",
        "open_recent",
        "list_files",
        "read_file",
        "run_terminal",
    ]);
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(manifest))
        .expect("failed to configure AuraIA permissions");
}
