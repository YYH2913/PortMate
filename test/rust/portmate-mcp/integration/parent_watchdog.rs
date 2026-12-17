#![cfg(unix)]

use std::fs;
use std::io::{Read, Write};
use std::net::{SocketAddr, TcpStream};
use std::process::{Child, Command, Stdio};
use std::thread;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

const WATCHDOG_EXIT_TIMEOUT: Duration = Duration::from_secs(5);

#[test]
fn managed_http_sidecar_releases_port_after_parent_crash_even_if_sigterm_is_ignored() {
    let unique = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap()
        .as_nanos();
    let root = std::env::temp_dir().join(format!(
        "portmate-mcp-parent-watchdog-{}-{unique}",
        std::process::id()
    ));
    fs::create_dir_all(&root).unwrap();
    let pid_path = root.join("sidecar.pid");
    let stderr_path = root.join("sidecar.stderr");
    let reservation = std::net::TcpListener::bind(("127.0.0.1", 0)).unwrap();
    let address = reservation.local_addr().unwrap();
    drop(reservation);

    let parent = Command::new("sh")
        .arg("-c")
        .arg(
            r#"
# The sidecar inherits ignored signals. Its watchdog must not rely on SIGTERM.
trap '' TERM
PORTMATE_MCP_PARENT_PID=$$ \
PORTMATE_MCP_HTTP=1 \
PORTMATE_MCP_HTTP_ADDR=$4 \
PORTMATE_MCP_HTTP_TOKEN=portmate-parent-watchdog-test-token \
"$1" --http </dev/null >/dev/null 2>"$3" &
child=$!
printf '%s\n' "$child" >"$2"
IFS= read -r _ || exit 1
kill -0 "$child"
"#,
        )
        .arg("portmate-watchdog-parent")
        .arg(env!("CARGO_BIN_EXE_portmate-mcp"))
        .arg(&pid_path)
        .arg(&stderr_path)
        .arg(address.to_string())
        .stdin(Stdio::piped())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
        .unwrap();
    let mut parent = TestParent(parent);

    let pid = wait_for_pid(&pid_path, &mut parent.0, &stderr_path);
    wait_for_listener(address, &mut parent.0, pid, &stderr_path);
    parent.0.kill().unwrap();
    let parent_status = parent.0.wait().unwrap();
    assert!(
        !parent_status.success(),
        "the test parent unexpectedly exited normally"
    );

    let deadline = Instant::now() + WATCHDOG_EXIT_TIMEOUT;
    while process_exists(pid) {
        if Instant::now() >= deadline {
            terminate_process(pid);
            let diagnostics = fs::read_to_string(&stderr_path).unwrap_or_default();
            panic!("managed MCP HTTP sidecar {pid} survived its parent: {diagnostics}");
        }
        thread::sleep(Duration::from_millis(20));
    }

    let listener = std::net::TcpListener::bind(address).unwrap_or_else(|error| {
        let diagnostics = fs::read_to_string(&stderr_path).unwrap_or_default();
        panic!(
            "MCP HTTP listener {address} remained after its parent exited: {error}; {diagnostics}"
        );
    });
    drop(listener);

    fs::remove_dir_all(root).unwrap();
}

fn wait_for_pid(
    path: &std::path::Path,
    parent: &mut Child,
    stderr_path: &std::path::Path,
) -> libc::pid_t {
    let deadline = Instant::now() + WATCHDOG_EXIT_TIMEOUT;
    loop {
        if let Ok(value) = fs::read_to_string(path) {
            if let Ok(pid) = value.trim().parse::<libc::pid_t>() {
                return pid;
            }
        }
        if Instant::now() >= deadline {
            let diagnostics = fs::read_to_string(stderr_path).unwrap_or_default();
            panic!("test parent did not start the MCP sidecar: {diagnostics}");
        }
        assert!(
            parent.try_wait().unwrap().is_none(),
            "test parent exited before starting the MCP sidecar"
        );
        thread::sleep(Duration::from_millis(10));
    }
}

fn wait_for_listener(
    address: SocketAddr,
    parent: &mut Child,
    pid: libc::pid_t,
    stderr_path: &std::path::Path,
) {
    let deadline = Instant::now() + WATCHDOG_EXIT_TIMEOUT;
    loop {
        if probe_http_listener(address) {
            return;
        }
        if Instant::now() >= deadline {
            terminate_process(pid);
            let diagnostics = fs::read_to_string(stderr_path).unwrap_or_default();
            panic!(
                "MCP HTTP sidecar did not bind {address} before its parent exited: {diagnostics}"
            );
        }
        assert!(
            parent.try_wait().unwrap().is_none(),
            "test parent exited before MCP HTTP listener became ready"
        );
        thread::sleep(Duration::from_millis(10));
    }
}

fn probe_http_listener(address: SocketAddr) -> bool {
    let Ok(mut stream) = TcpStream::connect_timeout(&address, Duration::from_millis(100)) else {
        return false;
    };
    if stream
        .set_read_timeout(Some(Duration::from_millis(200)))
        .is_err()
        || stream
            .write_all(b"GET /mcp HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n")
            .is_err()
    {
        return false;
    }
    let mut response = Vec::new();
    stream.read_to_end(&mut response).is_ok()
        && response.starts_with(b"HTTP/1.1 405 Method Not Allowed")
}

struct TestParent(Child);

impl Drop for TestParent {
    fn drop(&mut self) {
        if matches!(self.0.try_wait(), Ok(None)) {
            let _ = self.0.kill();
            let _ = self.0.wait();
        }
    }
}

fn process_exists(pid: libc::pid_t) -> bool {
    if unsafe { libc::kill(pid, 0) } == 0 {
        return true;
    }
    std::io::Error::last_os_error().raw_os_error() != Some(libc::ESRCH)
}

fn terminate_process(pid: libc::pid_t) {
    if process_exists(pid) {
        unsafe {
            libc::kill(pid, libc::SIGKILL);
        }
    }
}
