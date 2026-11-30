; Flower Discord installer. Per-user install, no admin prompt.
Unicode true
ManifestDPIAware true
SetCompressor /SOLID lzma

!define APP      "Flower Discord"
!define EXE      "Flower Discord.exe"
!ifndef VERSION
  !define VERSION "1.2.0"
!endif
!define UNKEY    "Software\Microsoft\Windows\CurrentVersion\Uninstall\dev.flowerclient.discord"
!ifndef SRC
  !define SRC "..\dist\win-unpacked"
!endif

Name "${APP}"
OutFile "..\dist\FlowerDiscord-Setup-${VERSION}.exe"
InstallDir "$LOCALAPPDATA\Programs\${APP}"
InstallDirRegKey HKCU "${UNKEY}" "InstallLocation"
RequestExecutionLevel user
BrandingText "Flower Discord ${VERSION}"

VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "${APP}"
VIAddVersionKey "FileDescription" "${APP} Setup"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "CompanyName" "Vizezx"
VIAddVersionKey "LegalCopyright" "Vizezx"

!include "MUI2.nsh"
!include "FileFunc.nsh"
!include "LogicLib.nsh"

!define MUI_ICON   "icon.ico"
!define MUI_UNICON "icon.ico"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "Flower Discord"
!define MUI_WELCOMEPAGE_TEXT "Discord in the Flower look: themes, quiet plugins and less tracking.$\r$\n$\r$\nYou sign in with your normal Discord account. Flower never sees your password.$\r$\n$\r$\nClick Next to continue."
!define MUI_FINISHPAGE_RUN "$INSTDIR\${EXE}"
!define MUI_FINISHPAGE_RUN_TEXT "Open Flower Discord"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_COMPONENTS
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

!macro CloseApp
  nsExec::Exec 'taskkill /F /IM "${EXE}" /T'
  Sleep 600
!macroend

Section "Flower Discord" SecApp
  SectionIn RO
  !insertmacro CloseApp
  SetOutPath "$INSTDIR"
  RMDir /r "$INSTDIR\resources"
  RMDir /r "$INSTDIR\locales"
  File /r "${SRC}\*.*"
  File "/oname=$INSTDIR\icon.ico" "icon.ico"
  WriteUninstaller "$INSTDIR\Uninstall Flower Discord.exe"

  CreateShortCut "$SMPROGRAMS\${APP}.lnk" "$INSTDIR\${EXE}" "" "$INSTDIR\icon.ico" 0

  WriteRegStr   HKCU "${UNKEY}" "DisplayName" "${APP}"
  WriteRegStr   HKCU "${UNKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr   HKCU "${UNKEY}" "Publisher" "Vizezx"
  WriteRegStr   HKCU "${UNKEY}" "DisplayIcon" "$INSTDIR\icon.ico"
  WriteRegStr   HKCU "${UNKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr   HKCU "${UNKEY}" "UninstallString" '"$INSTDIR\Uninstall Flower Discord.exe"'
  WriteRegStr   HKCU "${UNKEY}" "QuietUninstallString" '"$INSTDIR\Uninstall Flower Discord.exe" /S'
  WriteRegDWORD HKCU "${UNKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNKEY}" "NoRepair" 1
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  IntFmt $0 "0x%08X" $0
  WriteRegDWORD HKCU "${UNKEY}" "EstimatedSize" "$0"
SectionEnd

Section "Desktop shortcut" SecDesktop
  CreateShortCut "$DESKTOP\${APP}.lnk" "$INSTDIR\${EXE}" "" "$INSTDIR\icon.ico" 0
SectionEnd

Section /o "Open when Windows starts" SecStartup
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${APP}" '"$INSTDIR\${EXE}"'
SectionEnd

; After a silent self-update (the app's updater passes --force-run), open Flower again.
Function .onInstSuccess
  ${GetParameters} $R0
  ClearErrors
  ${GetOptions} $R0 "--force-run" $R1
  ${IfNot} ${Errors}
    Exec '"$INSTDIR\${EXE}"'
  ${EndIf}
FunctionEnd

LangString DESC_App ${LANG_ENGLISH} "The Flower Discord app."
LangString DESC_Desktop ${LANG_ENGLISH} "Put a Flower Discord shortcut on your desktop."
LangString DESC_Startup ${LANG_ENGLISH} "Start Flower Discord when you sign in to Windows. You can change this later in Flower's settings."
!insertmacro MUI_FUNCTION_DESCRIPTION_BEGIN
  !insertmacro MUI_DESCRIPTION_TEXT ${SecApp} $(DESC_App)
  !insertmacro MUI_DESCRIPTION_TEXT ${SecDesktop} $(DESC_Desktop)
  !insertmacro MUI_DESCRIPTION_TEXT ${SecStartup} $(DESC_Startup)
!insertmacro MUI_FUNCTION_DESCRIPTION_END

Section "un.Flower Discord" UnSecApp
  SectionIn RO
  !insertmacro CloseApp
  Delete "$DESKTOP\${APP}.lnk"
  Delete "$SMPROGRAMS\${APP}.lnk"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${APP}"
  DeleteRegKey HKCU "${UNKEY}"
  RMDir /r "$INSTDIR"
SectionEnd

Section /o "un.Also remove my settings, themes and Discord login" UnSecData
  RMDir /r "$APPDATA\${APP}"
  RMDir /r "$APPDATA\flower-discord"
SectionEnd
