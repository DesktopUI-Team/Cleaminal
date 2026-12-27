// The installer built by Tauri is carried inside the setup program.
// scripts/setup.mjs says where it is. Without one this builds the uninstaller.
fn main() {
    println!("cargo:rerun-if-env-changed=CLEAMINAL_PAYLOAD");
    println!("cargo:rerun-if-changed=../src-tauri/tauri.conf.json");
    let out = std::path::PathBuf::from(std::env::var("OUT_DIR").unwrap()).join("payload.exe");
    match std::env::var("CLEAMINAL_PAYLOAD") {
        Ok(payload) => {
            println!("cargo:rerun-if-changed={payload}");
            std::fs::copy(&payload, out).expect("could not read the installer");
        }
        Err(_) => std::fs::write(out, []).expect("could not write the empty payload"),
    }

    // An exe with "setup" in its name is otherwise liable to ask for administrator rights.
    let manifest = r#"<assembly xmlns="urn:schemas-microsoft-com:asm.v1" manifestVersion="1.0">
  <dependency>
    <dependentAssembly>
      <assemblyIdentity type="win32" name="Microsoft.Windows.Common-Controls" version="6.0.0.0"
        processorArchitecture="*" publicKeyToken="6595b64144ccf1df" language="*" />
    </dependentAssembly>
  </dependency>
  <trustInfo xmlns="urn:schemas-microsoft-com:asm.v3">
    <security>
      <requestedPrivileges>
        <requestedExecutionLevel level="asInvoker" uiAccess="false" />
      </requestedPrivileges>
    </security>
  </trustInfo>
</assembly>"#;
    let windows = tauri_build::WindowsAttributes::new().app_manifest(manifest);
    tauri_build::try_build(tauri_build::Attributes::new().windows_attributes(windows))
        .expect("could not build the setup program");
}
