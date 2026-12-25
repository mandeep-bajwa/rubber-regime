Unicode true
!include MUI2.nsh
Name "Cousin Arcade"
OutFile "${OUT}"
RequestExecutionLevel user
InstallDir "$LOCALAPPDATA\Programs\Cousin Arcade"
SetCompressor /SOLID lzma
!define KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\CousinArcade"
!define MUI_ICON "icon.ico"
!define MUI_UNICON "icon.ico"
!define MUI_FINISHPAGE_RUN "$INSTDIR\Cousin Arcade.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Open Cousin Arcade"
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "Cousin Arcade"
VIAddVersionKey "FileDescription" "Cousin Arcade Setup"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "LegalCopyright" "Mandeep Bajwa"
Section
  ; Close a running copy, then replace the program files. Games and saves live elsewhere and are kept.
  nsExec::Exec 'taskkill /IM "Cousin Arcade.exe" /F'
  Pop $0
  Sleep 800
  RMDir /r "$INSTDIR\resources"
  RMDir /r "$INSTDIR\locales"
  SetOutPath "$INSTDIR"
  File /r "${SRC}/*.*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$SMPROGRAMS\Cousin Arcade.lnk" "$INSTDIR\Cousin Arcade.exe"
  CreateShortcut "$DESKTOP\Cousin Arcade.lnk" "$INSTDIR\Cousin Arcade.exe"
  WriteRegStr HKCU "Software\Classes\cousinarcade" "" "URL:Cousin Arcade invite"
  WriteRegStr HKCU "Software\Classes\cousinarcade" "URL Protocol" ""
  WriteRegStr HKCU "Software\Classes\cousinarcade\shell\open\command" "" '"$INSTDIR\Cousin Arcade.exe" "%1"'
  WriteRegStr HKCU "${KEY}" "DisplayName" "Cousin Arcade"
  WriteRegStr HKCU "${KEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${KEY}" "Publisher" "Mandeep Bajwa"
  WriteRegStr HKCU "${KEY}" "DisplayIcon" "$INSTDIR\Cousin Arcade.exe"
  WriteRegStr HKCU "${KEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKCU "${KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${KEY}" "NoRepair" 1
SectionEnd
Section "Uninstall"
  nsExec::Exec 'taskkill /IM "Cousin Arcade.exe" /F'
  Pop $0
  Sleep 800
  RMDir /r "$INSTDIR\resources"
  RMDir /r "$INSTDIR\locales"
  Delete "$INSTDIR\*.*"
  RMDir "$INSTDIR"
  Delete "$SMPROGRAMS\Cousin Arcade.lnk"
  Delete "$DESKTOP\Cousin Arcade.lnk"
  DeleteRegKey HKCU "Software\Classes\cousinarcade"
  DeleteRegKey HKCU "${KEY}"
SectionEnd
