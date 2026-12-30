// Replacement mode. Waits without a window for Terminal, Command Prompt or
// PowerShell to be opened, then opens Cleaminal in its place.
//
//   cleaminal-startup          wait and replace
//   cleaminal-startup --on     start now and at every sign in
//   cleaminal-startup --off    stop, and do not start again
//   cleaminal-startup --stop   stop until the next sign in
//   cleaminal-startup --status exit with 0 when replacement mode is on
#![windows_subsystem = "windows"]

mod launch;
mod process;
mod setup;
mod watch;

fn main() {
    match std::env::args().nth(1).as_deref() {
        None => watch::run(),
        Some("--on") => setup::turn_on(),
        Some("--off") => setup::turn_off(),
        Some("--stop") => setup::stop(),
        Some("--status") => std::process::exit(if setup::is_on() { 0 } else { 1 }),
        Some(_) => std::process::exit(2),
    }
}
