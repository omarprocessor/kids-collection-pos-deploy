; Inno Setup script — compile on Windows with Inno Setup 6:
;   iscc /DMyAppVersion=1.1.2 ops-device-service.iss

#ifndef MyAppVersion
  #define MyAppVersion "1.1.2"
#endif

[Setup]
AppId={{8F4E2A91-6C3D-4B15-9E2F-A1B2C3D4E5F6}
AppName=OPS Device Service
AppVersion={#MyAppVersion}
AppVerName=OPS Device Service {#MyAppVersion}
AppPublisher=Kids Collection POS
AppPublisherURL=https://a-a-pos.omarprocessor.co.ke
DefaultDirName={autopf}\OPSDeviceService
DefaultGroupName=OPS Device Service
DisableProgramGroupPage=yes
OutputDir=..\..\..\dist\ops-installers
OutputBaseFilename=ops-device-service-{#MyAppVersion}-setup
Compression=lzma2
SolidCompression=yes
PrivilegesRequired=admin
ArchitecturesInstallIn64BitMode=x64compatible
WizardStyle=modern
UninstallDisplayName=OPS Device Service
CloseApplications=force
RestartApplications=no

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Files]
Source: "..\..\ops_device_service\*"; DestDir: "{app}\ops_device_service"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "..\..\requirements.txt"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\scripts\*"; DestDir: "{app}\packaging\scripts"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "python-bootstrap.ps1"; DestDir: "{app}"; Flags: ignoreversion
Source: "stop-legacy-ops.ps1"; DestDir: "{app}"; Flags: ignoreversion
Source: "install-service.ps1"; DestDir: "{app}"; Flags: ignoreversion
Source: "register-autostart.ps1"; DestDir: "{app}"; Flags: ignoreversion
Source: "uninstall-service.ps1"; DestDir: "{app}"; Flags: ignoreversion
Source: "repair-service.ps1"; DestDir: "{app}"; Flags: ignoreversion
Source: "repair-service.bat"; DestDir: "{app}"; Flags: ignoreversion
Source: "post-install.ps1"; DestDir: "{app}"; Flags: ignoreversion
Source: "install.ps1"; DestDir: "{app}"; Flags: ignoreversion
Source: "install.bat"; DestDir: "{app}"; Flags: ignoreversion
Source: "run-service.cmd"; DestDir: "{app}"; Flags: ignoreversion
Source: "start-ops.bat"; DestDir: "{app}"; Flags: ignoreversion
Source: "uninstall.ps1"; DestDir: "{app}"; Flags: ignoreversion
Source: "uninstall.bat"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{group}\Repair OPS Device Service"; Filename: "{app}\repair-service.bat"; Comment: "Fix OPS after reboot"
Name: "{group}\Uninstall OPS Device Service"; Filename: "{app}\uninstall.bat"

[Run]
Filename: "powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -File ""{app}\post-install.ps1"" -InstallDir ""{app}"""; StatusMsg: "Configuring OPS Device Service..."; Flags: runhidden waituntilterminated

[UninstallRun]
Filename: "powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -File ""{app}\uninstall.ps1"" -InstallRoot ""{app}"""; Flags: runhidden waituntilterminated

[InstallDelete]
Type: files; Name: "{app}\launch-ops.cmd"
Type: files; Name: "{app}\launch-ops-hidden.vbs"
