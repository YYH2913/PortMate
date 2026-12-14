#![cfg_attr(all(windows, not(debug_assertions)), windows_subsystem = "windows")]

fn main() {
    #[cfg(feature = "desktop")]
    if let Some(code) = portmate_lib::run_easytier_worker_if_requested() {
        std::process::exit(code);
    }
    portmate_lib::run();
}
