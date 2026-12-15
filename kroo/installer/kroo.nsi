; Instalador de KROO para Windows (NSIS 3, Modern UI 2).
; Se compila desde la carpeta del proyecto con:  makensis -DVERSION=x.y.z installer/kroo.nsi
; después de "npm run pack:win" (que deja la app lista en release/win-unpacked).

Unicode true
SetCompressor /SOLID lzma
ManifestDPIAware true
!addplugindir /x86-unicode "plugins"

!ifndef VERSION
  !define VERSION "1.0.0"
!endif
!define APPNAME "KROO"
!define APPID "com.kroo.desktop"
!define EXE "KROO.exe"
!define UNINST_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APPID}"

Name "${APPNAME}"
Caption "Instalar ${APPNAME}"
OutFile "..\release\KROO-Setup-${VERSION}.exe"
InstallDir "$LOCALAPPDATA\Programs\${APPNAME}"
InstallDirRegKey HKCU "${UNINST_KEY}" "InstallLocation"
RequestExecutionLevel user
BrandingText "${APPNAME} ${VERSION}"

VIProductVersion "${VERSION}.0"
VIAddVersionKey /LANG=0 "ProductName" "${APPNAME}"
VIAddVersionKey /LANG=0 "FileDescription" "Instalador de ${APPNAME}"
VIAddVersionKey /LANG=0 "FileVersion" "${VERSION}"
VIAddVersionKey /LANG=0 "ProductVersion" "${VERSION}"
VIAddVersionKey /LANG=0 "LegalCopyright" "${APPNAME}"

!include "MUI2.nsh"
!include "LogicLib.nsh"
!include "FileFunc.nsh"

!define MUI_ICON "..\build\icon.ico"
!define MUI_UNICON "..\build\icon.ico"
!define MUI_WELCOMEFINISHPAGE_BITMAP "welcome.bmp"
!define MUI_UNWELCOMEFINISHPAGE_BITMAP "welcome.bmp"
!define MUI_HEADERIMAGE
!define MUI_HEADERIMAGE_RIGHT
!define MUI_HEADERIMAGE_BITMAP "header.bmp"
!define MUI_HEADERIMAGE_UNBITMAP "header.bmp"
!define MUI_ABORTWARNING

!define MUI_WELCOMEPAGE_TITLE "Te damos la bienvenida a ${APPNAME}"
!define MUI_WELCOMEPAGE_TEXT "KROO es tu asistente personal al estilo J.A.R.V.I.S.: le hablas o le escribes y gestiona tus tareas, hábitos, notas y recordatorios, abre apps y webs y vigila tu PC.$\r$\n$\r$\nLlámalo desde cualquier sitio con Alt+K.$\r$\n$\r$\nPulsa Siguiente para continuar."
!define MUI_FINISHPAGE_TITLE "KROO está en línea"
!define MUI_FINISHPAGE_TEXT "KROO se ha instalado en tu PC. Tienes un acceso directo en el escritorio y en el menú Inicio.$\r$\n$\r$\nAl abrirlo, pega tu clave de OpenAI para conectar su cerebro."
!define MUI_FINISHPAGE_RUN "$INSTDIR\${EXE}"
!define MUI_FINISHPAGE_RUN_TEXT "Abrir KROO ahora"

!insertmacro MUI_PAGE_WELCOME
!define MUI_PAGE_CUSTOMFUNCTION_LEAVE DirLeave
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

!insertmacro MUI_LANGUAGE "Spanish"

; KROO siempre va en su propia carpeta "KROO" (así desinstalar nunca borra nada ajeno).
Function DirLeave
  StrCpy $0 $INSTDIR 1 -1
  ${If} $0 == "\"
    StrCpy $INSTDIR $INSTDIR -1
  ${EndIf}
  StrCpy $0 $INSTDIR "" -5
  ${If} $0 != "\KROO"
    StrCpy $INSTDIR "$INSTDIR\KROO"
  ${EndIf}
FunctionEnd

; Si KROO está abierto, hay que cerrarlo antes de copiar los archivos.
; En una actualización automática (/S) KROO se está cerrando solo: se espera hasta 30 s sin preguntar.
!macro CHECK_RUNNING ID
  StrCpy $R9 0
  retry_${ID}:
    nsExec::ExecToStack '"$SYSDIR\cmd.exe" /c "$SYSDIR\tasklist.exe" /FI "IMAGENAME eq ${EXE}" /NH | "$SYSDIR\find.exe" /I "${EXE}"'
    Pop $0
    Pop $1
    ${If} $0 == 0
      ${If} ${Silent}
        IntOp $R9 $R9 + 1
        ${If} $R9 < 30
          Sleep 1000
          Goto retry_${ID}
        ${EndIf}
        SetErrorLevel 2
        Abort
      ${EndIf}
      MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "KROO está abierto. Ciérralo (también desde el icono junto al reloj: clic derecho → Salir) y pulsa Reintentar." IDRETRY retry_${ID}
      Abort
    ${EndIf}
!macroend

Section "KROO" SecMain
  SectionIn RO
  !insertmacro CHECK_RUNNING inst

  ; Una instalación limpia de la app (los datos del usuario viven aparte, en %APPDATA%\KROO).
  RMDir /r "$INSTDIR\resources"
  RMDir /r "$INSTDIR\locales"

  SetOutPath "$INSTDIR"
  File /r "..\release\win-unpacked\*.*"

  WriteUninstaller "$INSTDIR\Desinstalar KROO.exe"

  CreateShortCut "$SMPROGRAMS\${APPNAME}.lnk" "$INSTDIR\${EXE}" "" "$INSTDIR\${EXE}" 0
  CreateShortCut "$DESKTOP\${APPNAME}.lnk" "$INSTDIR\${EXE}" "" "$INSTDIR\${EXE}" 0
  ; Identificador de la app en los accesos directos: necesario para las notificaciones de Windows.
  WinShell::SetLnkAUMI "$SMPROGRAMS\${APPNAME}.lnk" "${APPID}"
  WinShell::SetLnkAUMI "$DESKTOP\${APPNAME}.lnk" "${APPID}"

  WriteRegStr HKCU "${UNINST_KEY}" "DisplayName" "${APPNAME}"
  WriteRegStr HKCU "${UNINST_KEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNINST_KEY}" "Publisher" "${APPNAME}"
  WriteRegStr HKCU "${UNINST_KEY}" "DisplayIcon" "$INSTDIR\${EXE},0"
  WriteRegStr HKCU "${UNINST_KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINST_KEY}" "UninstallString" '"$INSTDIR\Desinstalar KROO.exe"'
  WriteRegStr HKCU "${UNINST_KEY}" "QuietUninstallString" '"$INSTDIR\Desinstalar KROO.exe" /S'
  WriteRegDWORD HKCU "${UNINST_KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINST_KEY}" "NoRepair" 1
  WriteRegDWORD HKCU "${UNINST_KEY}" "EstimatedSize" 368000
SectionEnd

; Actualización automática: «KROO-Setup.exe /S --relaunch» vuelve a abrir KROO al terminar.
Function .onInstSuccess
  ${If} ${Silent}
    ${GetParameters} $R0
    ClearErrors
    ${GetOptions} $R0 "--relaunch" $R1
    ${IfNot} ${Errors}
      Exec '"$INSTDIR\${EXE}"'
    ${EndIf}
  ${EndIf}
FunctionEnd

Section "Uninstall"
  !insertmacro CHECK_RUNNING un
  Delete "$SMPROGRAMS\${APPNAME}.lnk"
  Delete "$DESKTOP\${APPNAME}.lnk"
  ${If} ${FileExists} "$INSTDIR\${EXE}"
    RMDir /r "$INSTDIR"
  ${Else}
    Delete "$INSTDIR\Desinstalar KROO.exe"
    RMDir "$INSTDIR"
  ${EndIf}
  DeleteRegKey HKCU "${UNINST_KEY}"
  ; Tus datos y tu clave cifrada (en %APPDATA%\KROO) se conservan por si vuelves a instalar.
  ; Quita también el arranque con Windows si estaba activado.
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${APPID}"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${APPNAME}"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "electron.app.${APPNAME}"
SectionEnd
