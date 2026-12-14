use super::*;
use std::ffi::OsStr;
use std::os::windows::{
    ffi::OsStrExt,
    io::{AsRawHandle, FromRawHandle, OwnedHandle},
};
use std::ptr;
use tokio::net::windows::named_pipe::{ClientOptions, ServerOptions};
use windows_sys::Win32::{
    Foundation::{LocalFree, ERROR_CANCELLED, WAIT_OBJECT_0},
    Security::{
        Authorization::{ConvertStringSecurityDescriptorToSecurityDescriptorW, SDDL_REVISION_1},
        GetTokenInformation, TokenElevation, PSECURITY_DESCRIPTOR, SECURITY_ATTRIBUTES,
        TOKEN_ELEVATION, TOKEN_QUERY,
    },
    Storage::FileSystem::{
        CreateDirectoryW, FILE_FLAG_OPEN_REPARSE_POINT, FILE_SHARE_READ, SECURITY_IDENTIFICATION,
    },
    System::{
        Com::{CoInitializeEx, CoUninitialize, COINIT_APARTMENTTHREADED, COINIT_DISABLE_OLE1DDE},
        Pipes::{GetNamedPipeClientProcessId, GetNamedPipeServerProcessId},
        Threading::{GetCurrentProcess, GetProcessId, OpenProcessToken, WaitForSingleObject},
    },
    UI::{
        Shell::{
            ShellExecuteExW, SEE_MASK_FLAG_NO_UI, SEE_MASK_NOASYNC, SEE_MASK_NOCLOSEPROCESS,
            SHELLEXECUTEINFOW,
        },
        WindowsAndMessaging::SW_HIDE,
    },
};

pub(super) struct Launcher(OwnedHandle);

fn pipe_name(id: Uuid) -> String {
    format!(r"\\.\pipe\PortMate.EasyTier.{id}")
}

fn wide(value: &OsStr) -> Vec<u16> {
    value.encode_wide().chain(std::iter::once(0)).collect()
}

pub(super) fn is_elevated() -> bool {
    unsafe {
        let mut token = ptr::null_mut();
        if OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &mut token) == 0 {
            return false;
        }
        let token = OwnedHandle::from_raw_handle(token);
        let mut elevation = TOKEN_ELEVATION::default();
        let mut returned = 0;
        GetTokenInformation(
            token.as_raw_handle(),
            TokenElevation,
            (&mut elevation as *mut TOKEN_ELEVATION).cast(),
            std::mem::size_of::<TOKEN_ELEVATION>() as u32,
            &mut returned,
        ) != 0
            && elevation.TokenIsElevated != 0
    }
}

pub(super) async fn authorize(
    window: &WebviewWindow,
    id: Uuid,
) -> Result<(Channel, Launcher), EasyTierError> {
    // The random name separates concurrent app instances. Only the process
    // created by UAC can receive the request, even if a client races to connect.
    let server = ServerOptions::new()
        .first_pipe_instance(true)
        .reject_remote_clients(true)
        .create(pipe_name(id))
        .map_err(channel_error)?;
    #[cfg(feature = "desktop")]
    let hwnd = window
        .hwnd()
        .map_err(|error| failure("authorization-failed", error))?
        .0 as usize;
    #[cfg(not(feature = "desktop"))]
    let hwnd = {
        let _ = window;
        0
    };
    let launcher = tauri::async_runtime::spawn_blocking(move || launch_with_uac(hwnd, id))
        .await
        .map_err(|error| failure("authorization-failed", error))??;
    let expected = unsafe { GetProcessId(launcher.0.as_raw_handle()) };
    if expected == 0 {
        return Err(channel_error(io::Error::last_os_error()));
    }
    let deadline = Instant::now() + IPC_TIMEOUT;
    loop {
        let connection = tokio::time::timeout(Duration::from_millis(200), server.connect()).await;
        if let Ok(result) = connection {
            result.map_err(channel_error)?;
            let mut client = 0;
            if unsafe { GetNamedPipeClientProcessId(server.as_raw_handle(), &mut client) } != 0
                && client == expected
            {
                return Ok((Box::new(server), launcher));
            }
            server.disconnect().map_err(channel_error)?;
        }
        if Instant::now() >= deadline
            || unsafe { WaitForSingleObject(launcher.0.as_raw_handle(), 0) } == WAIT_OBJECT_0
        {
            return Err(failure(
                "authorization-failed",
                "The authorized EasyTier helper did not connect",
            ));
        }
    }
}

fn launch_with_uac(window: usize, id: Uuid) -> Result<Launcher, EasyTierError> {
    let path = std::env::current_exe().map_err(channel_error)?;
    crate::shell_elevation::require_local_windows_path(&path)
        .map_err(|e| failure("authorization-failed", e))?;
    let folder = path.parent().ok_or_else(|| {
        failure(
            "authorization-failed",
            "Missing PortMate application directory",
        )
    })?;
    let _directory = BoundDirectory::open(folder).map_err(channel_error)?;
    // Keep the local executable in place while the user considers the prompt.
    let image = OpenOptions::new()
        .read(true)
        .share_mode(FILE_SHARE_READ)
        .custom_flags(FILE_FLAG_OPEN_REPARSE_POINT)
        .open(&path)
        .map_err(channel_error)?;
    let metadata = image.metadata().map_err(channel_error)?;
    if !metadata.is_file() || metadata.file_attributes() & 0x400 != 0 {
        return Err(failure(
            "authorization-failed",
            "PortMate executable is not a regular local file",
        ));
    }
    let system = npcap::system_directory()?;
    let parameters = format!("{WORKER_ARG} {} {id}", std::process::id());
    let exe = wide(path.as_os_str());
    let directory = wide(system.as_os_str());
    let action = wide(OsStr::new("runas"));
    let parameters = wide(OsStr::new(&parameters));
    // The Shell API can activate COM extensions, so initialize an STA on this
    // blocking thread and pair every successful initialization with cleanup.
    let com = unsafe {
        CoInitializeEx(
            ptr::null(),
            COINIT_APARTMENTTHREADED as u32 | COINIT_DISABLE_OLE1DDE as u32,
        )
    };
    if com < 0 {
        return Err(failure(
            "authorization-failed",
            format!("Cannot initialize Windows authorization ({com:#x})"),
        ));
    }
    struct Apartment;
    impl Drop for Apartment {
        fn drop(&mut self) {
            unsafe { CoUninitialize() };
        }
    }
    let _apartment = Apartment;
    let mut settings = SHELLEXECUTEINFOW {
        cbSize: std::mem::size_of::<SHELLEXECUTEINFOW>() as u32,
        fMask: SEE_MASK_NOCLOSEPROCESS | SEE_MASK_NOASYNC | SEE_MASK_FLAG_NO_UI,
        hwnd: window as _,
        lpVerb: action.as_ptr(),
        lpFile: exe.as_ptr(),
        lpParameters: parameters.as_ptr(),
        lpDirectory: directory.as_ptr(),
        nShow: SW_HIDE,
        ..Default::default()
    };
    if unsafe { ShellExecuteExW(&mut settings) } == 0 {
        let error = io::Error::last_os_error();
        return Err(if error.raw_os_error() == Some(ERROR_CANCELLED as i32) {
            failure(
                "authorization-cancelled",
                "Windows authorization was cancelled",
            )
        } else {
            channel_error(error)
        });
    }
    if settings.hProcess.is_null() {
        return Err(failure(
            "authorization-failed",
            "Windows returned no EasyTier helper handle",
        ));
    }
    Ok(Launcher(unsafe {
        OwnedHandle::from_raw_handle(settings.hProcess)
    }))
}

pub(super) async fn connect(parent: u32, id: Uuid) -> io::Result<Channel> {
    let pipe = pipe_name(id);
    let peer = loop {
        match ClientOptions::new()
            .security_qos_flags(SECURITY_IDENTIFICATION)
            .open(&pipe)
        {
            Ok(peer) => break peer,
            Err(error)
                if error.raw_os_error()
                    == Some(windows_sys::Win32::Foundation::ERROR_PIPE_BUSY as i32) =>
            {
                // Wait for the controller to reject the unrelated client.
                tokio::time::sleep(Duration::from_millis(40)).await;
            }
            Err(error) => return Err(error),
        }
    };
    let mut server = 0;
    if unsafe { GetNamedPipeServerProcessId(peer.as_raw_handle(), &mut server) } == 0
        || server != parent
    {
        return Err(io::Error::new(
            io::ErrorKind::PermissionDenied,
            "Unexpected EasyTier controller",
        ));
    }
    Ok(Box::new(peer))
}

pub(super) struct Workspace(PathBuf);

impl Workspace {
    pub(super) fn path(&self) -> &Path {
        &self.0
    }
}

impl Drop for Workspace {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

pub(super) fn private_workspace() -> Result<Workspace, EasyTierError> {
    let system = npcap::system_directory()?;
    let base = system
        .parent()
        .ok_or_else(|| failure("component-failed", "Invalid Windows system directory"))?
        .join("Temp");
    let _base = BoundDirectory::open(&base).map_err(|e| failure("component-failed", e))?;
    let path = base.join(format!("PortMate-EasyTier-{}", Uuid::new_v4()));
    // Only SYSTEM and Administrators may read/write the staged payload. The
    // Owner Rights ACE removes the owner's implicit WRITE_DAC even when the
    // elevated token and its filtered token have the same user SID.
    let sddl = wide(OsStr::new(
        "D:P(A;OICI;FA;;;SY)(A;OICI;FA;;;BA)(A;OICI;RC;;;OW)",
    ));
    let mut descriptor: PSECURITY_DESCRIPTOR = ptr::null_mut();
    if unsafe {
        ConvertStringSecurityDescriptorToSecurityDescriptorW(
            sddl.as_ptr(),
            SDDL_REVISION_1,
            &mut descriptor,
            ptr::null_mut(),
        )
    } == 0
    {
        return Err(failure("component-failed", io::Error::last_os_error()));
    }
    let attrs = SECURITY_ATTRIBUTES {
        nLength: std::mem::size_of::<SECURITY_ATTRIBUTES>() as u32,
        lpSecurityDescriptor: descriptor,
        bInheritHandle: 0,
    };
    let result = if unsafe { CreateDirectoryW(wide(path.as_os_str()).as_ptr(), &attrs) } == 0 {
        Err(failure("component-failed", io::Error::last_os_error()))
    } else {
        Ok(Workspace(path))
    };
    unsafe { LocalFree(descriptor) };
    result
}

pub(super) fn configure_core(command: &mut tokio::process::Command, workspace: &Path) {
    command.env("TEMP", workspace).env("TMP", workspace);
}

#[cfg(test)]
#[path = "../../../../test/rust/portmate/unit/easytier_elevation_windows.rs"]
mod tests;
