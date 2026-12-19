// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    if pavilion_space_lib::handle_watchdog_mode() {
        return;
    }
    if !pavilion_space_lib::acquire_single_instance_lock() {
        return;
    }
    pavilion_space_lib::run()
}
