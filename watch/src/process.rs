// Looks up what a just opened shell is: who started it, and with what.
use std::ffi::c_void;
use std::mem::{size_of, zeroed};
use std::ptr::null_mut;

use windows_sys::Wdk::System::Threading::{NtQueryInformationProcess, ProcessBasicInformation};
use windows_sys::Win32::Foundation::{CloseHandle, FILETIME, HANDLE, INVALID_HANDLE_VALUE};
use windows_sys::Win32::System::Diagnostics::Debug::ReadProcessMemory;
use windows_sys::Win32::System::Diagnostics::ToolHelp::{
    CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W, TH32CS_SNAPPROCESS,
};
use windows_sys::Win32::System::SystemInformation::GetSystemTimeAsFileTime;
use windows_sys::Win32::System::Threading::{
    GetProcessTimes, OpenProcess, TerminateProcess, PROCESS_BASIC_INFORMATION,
    PROCESS_QUERY_INFORMATION, PROCESS_TERMINATE, PROCESS_VM_READ,
};

pub struct Entry {
    pub id: u32,
    pub parent: u32,
    pub name: String,
}

pub fn all() -> Vec<Entry> {
    let mut found = Vec::new();
    unsafe {
        let snapshot = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
        if snapshot == INVALID_HANDLE_VALUE {
            return found;
        }
        let mut entry: PROCESSENTRY32W = zeroed();
        entry.dwSize = size_of::<PROCESSENTRY32W>() as u32;
        let mut more = Process32FirstW(snapshot, &mut entry);
        while more != 0 {
            let length = entry.szExeFile.iter().position(|&c| c == 0).unwrap_or(0);
            found.push(Entry {
                id: entry.th32ProcessID,
                parent: entry.th32ParentProcessID,
                name: String::from_utf16_lossy(&entry.szExeFile[..length]),
            });
            more = Process32NextW(snapshot, &mut entry);
        }
        CloseHandle(snapshot);
    }
    found
}

pub struct Process(HANDLE);

impl Drop for Process {
    fn drop(&mut self) {
        unsafe { CloseHandle(self.0) };
    }
}

impl Process {
    // Fails for a shell run as administrator, which is then left alone.
    pub fn open(id: u32) -> Option<Self> {
        let access = PROCESS_QUERY_INFORMATION | PROCESS_VM_READ | PROCESS_TERMINATE;
        let handle = unsafe { OpenProcess(access, 0, id) };
        (!handle.is_null()).then(|| Self(handle))
    }

    pub fn age_in_seconds(&self) -> Option<u64> {
        let ticks = |time: FILETIME| (u64::from(time.dwHighDateTime) << 32) | u64::from(time.dwLowDateTime);
        unsafe {
            let (mut created, mut exited, mut kernel, mut user, mut now) =
                (zeroed(), zeroed(), zeroed(), zeroed(), zeroed());
            if GetProcessTimes(self.0, &mut created, &mut exited, &mut kernel, &mut user) == 0 {
                return None;
            }
            GetSystemTimeAsFileTime(&mut now);
            Some(ticks(now).saturating_sub(ticks(created)) / 10_000_000)
        }
    }

    fn read<T: Copy>(&self, address: usize) -> Option<T> {
        let mut value: T = unsafe { zeroed() };
        let ok = unsafe {
            ReadProcessMemory(
                self.0,
                address as *const c_void,
                (&raw mut value).cast(),
                size_of::<T>(),
                null_mut(),
            )
        };
        (ok != 0).then_some(value)
    }

    // A counted string: its length in bytes, then the address of the text.
    fn text(&self, address: usize) -> Option<String> {
        let length: u16 = self.read(address)?;
        let start: usize = self.read(address + 8)?;
        let mut units = vec![0u16; usize::from(length) / 2];
        let ok = unsafe {
            ReadProcessMemory(
                self.0,
                start as *const c_void,
                units.as_mut_ptr().cast(),
                units.len() * 2,
                null_mut(),
            )
        };
        (ok != 0).then(|| String::from_utf16_lossy(&units))
    }

    // The command line and the folder it was started in. The offsets are those
    // of the 64 bit process parameters.
    pub fn started_with(&self) -> Option<(String, String)> {
        let mut information: PROCESS_BASIC_INFORMATION = unsafe { zeroed() };
        let status = unsafe {
            NtQueryInformationProcess(
                self.0,
                ProcessBasicInformation,
                (&raw mut information).cast(),
                size_of::<PROCESS_BASIC_INFORMATION>() as u32,
                null_mut(),
            )
        };
        if status < 0 {
            return None;
        }
        let parameters: usize = self.read(information.PebBaseAddress as usize + 0x20)?;
        let folder = self.text(parameters + 0x38)?;
        let line = self.text(parameters + 0x70)?;
        Some((line, folder))
    }

    // Exit code 0, which Windows Terminal takes as a reason to close the tab.
    pub fn close(&self) {
        unsafe { TerminateProcess(self.0, 0) };
    }
}
