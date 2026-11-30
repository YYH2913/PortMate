# PortMate libssh-rs fork

This directory contains `libssh-rs` 0.3.8 from the published crates.io
archive. Its recorded upstream source commit is
`5cd2872a60a20cc84cea2c37a1388d2ef12b4653` from
<https://github.com/wez/libssh-rs>.

PortMate carries five API additions in `src/lib.rs`:

- `Session::userauth_gssapi()` safely locks the private session handle,
  calls the existing `libssh-rs-sys` `ssh_userauth_gssapi` binding, and maps
  the native result through the crate's existing `AuthStatus` conversion.
- `Session: Clone` shares the crate's existing synchronized session holder so
  blocking native calls can be owned by Tokio blocking tasks.
- `Session::send_keepalive()` safely exposes libssh's protocol keepalive call.
- `SshKey::key_type_name()` and `SshKey::export_public_key_base64()` expose the
  same host-key observation fields used by PortMate's existing trust store.

PortMate also corrects the argument order in `Channel::poll_timeout()` to match
libssh's `(channel, timeout, is_stderr)` C API. Channel reads preserve libssh's
distinct timeout, temporarily-unavailable, and EOF results, including the zero
value returned by some nonblocking libssh implementations when no data is ready.

`SftpFile::flush()` checks for `fsync@openssh.com` before sending the optional
extension request. This matches the russh backend and keeps uploads compatible
with SFTP servers that do not implement OpenSSH extensions.

Safe hard links keep the native `sftp_hardlink` path on libssh 0.11 and newer.
For older supported system libraries, a bounded, deadline-aware SFTP v3 exchange
uses an isolated subsystem on the same authenticated SSH connection. It checks
`hardlink@openssh.com` version 1 before requesting the same no-replace operation;
it never substitutes an overwriting rename or a remote-shell command. The
original SFTP channel and its request queue remain untouched.

Caller-supplied TCP sockets use identity-aware raw-slot cleanup. Although normal
libssh disconnect borrows `SSH_OPTIONS_FD`, write-error paths can close it. A
retained duplicate pins the underlying socket identity, preventing both Rust
OwnedFd aborts and accidental closure of an unrelated recycled descriptor.

Source-level attributes also allow the finite set of newer Clippy lints emitted
by the otherwise unchanged 0.3.8 sources, so workspace `-D warnings` checks can
keep treating this vendored package as a primary member.

Linux prefers a compatible system libssh. When the system libssh is missing or
too old, the PortMate build compiles the bundled libssh with GSSAPI if
`pkg-config krb5-gssapi` finds the Kerberos development files. This also enables
GSSAPI on the Ubuntu 22.04 release runner, which ships libssh 0.9.6.
The Linux CI verifies the linked implementation and exercises authentication
against the GSSAPI server matrix. Other targets use the vendored libssh and
OpenSSL build without GSSAPI.
