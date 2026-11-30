# PortMate libssh-rs-sys fork

This directory contains `libssh-rs-sys` 0.2.8 from the published crates.io
archive. Its recorded upstream source commit is
`5cd2872a60a20cc84cea2c37a1388d2ef12b4653` from
<https://github.com/wez/libssh-rs>.

PortMate carries two related Windows ABI fixes:

- The generated Rust `socket_t` binding uses `RawSocket` on Windows, matching
  libssh's `typedef SOCKET socket_t` declaration instead of assuming `c_int`.
- The vendored libssh `SSH_OPTIONS_FD` implementation retains the complete
  socket value instead of masking it to 16 bits. This is required for proxy and
  Jump Host connections that pass a pre-connected socket to libssh.

The vendored C sources were updated from libssh 0.11.4 to the
[libssh 0.11.5 release archive](https://www.libssh.org/files/0.11/libssh-0.11.5.tar.xz).
The archive SHA-256 is
`6898ba9dd836d618b71dc7a4bb786a502c173cef5cafbf20fe5e0567ba4ea30c`.
The release signature verified with libssh key
`88A228D89B07C2C77D0C780903D5DF8CFDD3E8E7`.
The update preserves PortMate's existing patches and reports version 0.11.5.

The build detects whether the selected system library provides the libssh 0.11
`sftp_hardlink` API. The optional-call wrapper does not link this symbol on older
system libraries; the safe Rust wrapper handles their protocol compatibility.
Bundled libssh keeps the direct native call.

The Rust wrapper remains MIT licensed. The vendored libssh source is licensed
under LGPL-2.1; its `COPYING` and `BSD` notices are retained under `vendored/`.
