//! `omd`: the engine on the command line. One JSON request per input line, one JSON
//! response per output line, so scripts and agents can drive it without a runtime.
//!
//! ```sh
//! echo '{"op":"derive","expr":"x^2 sin x"}' | omd
//! omd '{"op":"capabilities"}'
//! ```

use std::io::{self, BufRead, Write};

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    if matches!(args.first().map(String::as_str), Some("-h" | "--help")) {
        println!(
            "omd {}: one JSON request per line on stdin, or as the first argument.",
            omd_core::VERSION
        );
        println!(r#"Example: echo '{{"op":"capabilities"}}' | omd"#);
        return;
    }
    let mut out = io::stdout().lock();
    if let Some(req) = args.first() {
        let _ = writeln!(out, "{}", omd_core::protocol::handle(req));
        return;
    }
    for line in io::stdin().lock().lines() {
        let Ok(line) = line else { break };
        if line.trim().is_empty() {
            continue;
        }
        if writeln!(out, "{}", omd_core::protocol::handle(&line)).is_err() {
            break;
        }
        let _ = out.flush();
    }
}
