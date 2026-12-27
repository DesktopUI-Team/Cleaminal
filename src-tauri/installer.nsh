; Adds a folder menu entry, and offers GNU nano after installing, if no nano can be found on PATH.
; Cleaminal does not ship it: winget downloads it from nano-editor.org.
; A silent install answers No.

; Adds "Open in Cleaminal" to the menu of a folder, and of the space inside one.
; The "\." keeps a drive root such as C:\ from swallowing the closing quote.
!macro CleaminalMenu KEY
    WriteRegStr HKCU "Software\Classes\${KEY}\shell\Cleaminal" "" "Open in Cleaminal"
    WriteRegStr HKCU "Software\Classes\${KEY}\shell\Cleaminal" "Icon" "$INSTDIR\cleaminal.exe"
    WriteRegStr HKCU "Software\Classes\${KEY}\shell\Cleaminal\command" "" '"$INSTDIR\cleaminal.exe" "%V\."'
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
    DeleteRegKey HKCU "Software\Classes\Directory\shell\Cleaminal"
    DeleteRegKey HKCU "Software\Classes\Directory\Background\shell\Cleaminal"
!macroend

!macro NSIS_HOOK_POSTINSTALL
    !insertmacro CleaminalMenu "Directory"
    !insertmacro CleaminalMenu "Directory\Background"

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
!macroend
