#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    if let Err(error) = auraia::run() {
        eprintln!("AuraIA: {error}");
        std::process::exit(1);
    }
}
