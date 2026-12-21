param([string]$ProfileDirectory = "$PSScriptRoot\..\..\windows-local")
$ErrorActionPreference = 'Stop'
$profilePath = (Resolve-Path -LiteralPath $ProfileDirectory).Path
foreach ($file in 'profile.dpapi', '.env', 'docker-compose.images.yml', 'connector.mjs') {
    if (!(Test-Path -LiteralPath (Join-Path $profilePath $file))) {
        throw "Missing $file in the selected Junior installation."
    }
}
$output = if ($env:CARGO_TARGET_DIR) { Join-Path $env:CARGO_TARGET_DIR 'debug' } else { "$PSScriptRoot\target\debug" }
if (!(Test-Path "$output\junior-native.exe")) { throw 'Run cargo build --locked first.' }
$node = (Get-Command node.exe).Source
$icon = "$PSScriptRoot\..\desktop\assets\icon.ico"
$launcher = "$output\JuniorLauncher.exe"
& "$env:windir\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:winexe "/win32icon:$icon" "/out:$launcher" "$PSScriptRoot\Launcher.cs"
if ($LASTEXITCODE) { throw 'Could not compile the Junior launcher.' }
$shell = New-Object -ComObject WScript.Shell
foreach ($folder in 'DesktopDirectory', 'Programs') {
    $link = $shell.CreateShortcut((Join-Path ([Environment]::GetFolderPath($folder)) 'Junior.lnk'))
    $link.TargetPath = $launcher
    $link.Arguments = '"{0}" "{1}"' -f $node, (Resolve-Path "$PSScriptRoot\..\..\windows-local\launch.mjs").Path
    $link.WorkingDirectory = $profilePath
    $link.IconLocation = "$launcher,0"
    $link.WindowStyle = 1
    $link.Save()
}
