; Adds a folder menu entry, then offers two things: GNU nano, if no nano can be
; found on PATH, and replacement mode. A silent install answers No to both.
; Cleaminal does not ship nano: winget downloads it from nano-editor.org.

; Adds "Open in Cleaminal" to the menu of a folder, and of the space inside one.
; The "\." keeps a drive root such as C:\ from swallowing the closing quote.
!macro CleaminalMenu KEY
    WriteRegStr HKCU "Software\Classes\${KEY}\shell\Cleaminal" "" "Open in Cleaminal"
    WriteRegStr HKCU "Software\Classes\${KEY}\shell\Cleaminal" "Icon" "$INSTDIR\cleaminal.exe"
    WriteRegStr HKCU "Software\Classes\${KEY}\shell\Cleaminal\command" "" '"$INSTDIR\cleaminal.exe" "%V\."'
!macroend

; The replacement mode helper keeps its own file open while it runs. Up to
; 0.1.0 it was called cleaminal-watch.exe.
!macro CleaminalHelper OPTION
    ${If} ${FileExists} "$INSTDIR\cleaminal-watch.exe"
        ExecWait '"$INSTDIR\cleaminal-watch.exe" ${OPTION}'
    ${EndIf}
    ${If} ${FileExists} "$INSTDIR\cleaminal-startup.exe"
        ExecWait '"$INSTDIR\cleaminal-startup.exe" ${OPTION}'
    ${EndIf}
!macroend

!macro NSIS_HOOK_PREINSTALL
    !insertmacro CleaminalHelper "--stop"
!macroend

; An update keeps replacement mode as it was. Removing Cleaminal turns it off.
!macro NSIS_HOOK_PREUNINSTALL
    ${If} $UpdateMode = 1
        !insertmacro CleaminalHelper "--stop"
    ${Else}
        !insertmacro CleaminalHelper "--off"
    ${EndIf}
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
    DeleteRegKey HKCU "Software\Classes\Directory\shell\Cleaminal"
    DeleteRegKey HKCU "Software\Classes\Directory\Background\shell\Cleaminal"
!macroend

!macro NSIS_HOOK_POSTINSTALL
    !insertmacro CleaminalMenu "Directory"
    !insertmacro CleaminalMenu "Directory\Background"

    ; Removing from Settings or Control Panel opens the themed uninstaller, which
    ; runs uninstall.exe itself.
    WriteRegStr SHCTX "${UNINSTKEY}" "UninstallString" '"$INSTDIR\cleaminal-uninstall.exe"'

    nsExec::Exec '"$SYSDIR\where.exe" nano'
    Pop $0
    ${If} $0 != 0
        MessageBox MB_YESNO|MB_ICONQUESTION "nano, a small text editor for the terminal, is not installed.$\r$\n$\r$\nInstall it now? Windows Package Manager (winget) downloads GNU nano from nano-editor.org." /SD IDNO IDNO nano_done
        DetailPrint "Installing nano"
        nsExec::ExecToLog 'winget install --id GNU.Nano --exact --source winget --accept-package-agreements --accept-source-agreements --disable-interactivity'
        Pop $0
        ${If} $0 != 0
            MessageBox MB_OK|MB_ICONEXCLAMATION "nano could not be installed. You can install it later by running:$\r$\n$\r$\nwinget install GNU.Nano" /SD IDOK
        ${EndIf}
        nano_done:
    ${EndIf}

    ; Asked last. If it is already on, start the new helper without asking.
    ExecWait '"$INSTDIR\cleaminal-startup.exe" --status' $0
    ${If} $0 != 0
        MessageBox MB_YESNO|MB_ICONQUESTION "Use Cleaminal in place of Windows Terminal, Command Prompt and PowerShell?$\r$\n$\r$\nOpening any of them will open Cleaminal instead. A small helper with no window runs from sign in to do this. Hold Shift while opening one to get the original.$\r$\n$\r$\nYou can change this later in Settings, under Replacement mode." /SD IDNO IDNO replace_done
    ${EndIf}
    ExecWait '"$INSTDIR\cleaminal-startup.exe" --on'
    replace_done:
    Delete "$INSTDIR\cleaminal-watch.exe"
!macroend
