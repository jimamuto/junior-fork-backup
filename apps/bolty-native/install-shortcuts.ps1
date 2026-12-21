param([string]$ProfileDirectory = "$PSScriptRoot\..\..\windows-local")
$ErrorActionPreference = 'Stop'
$profilePath = (Resolve-Path -LiteralPath $ProfileDirectory).Path
foreach ($file in 'profile.dpapi', '.env', 'docker-compose.images.yml', 'connector.mjs') {
    if (!(Test-Path -LiteralPath (Join-Path $profilePath $file))) {
        throw "Missing $file in the selected Bolty installation."
    }
}
$output = "$PSScriptRoot\target\debug"
if (!(Test-Path "$output\bolty-native.exe")) { throw 'Run cargo build --locked first.' }
$node = (Get-Command node.exe).Source
$icon = "$PSScriptRoot\..\desktop\assets\icon.ico"
$launcher = "$output\BoltyLauncher.exe"
& "$env:windir\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:winexe "/win32icon:$icon" "/out:$launcher" "$PSScriptRoot\Launcher.cs"
if ($LASTEXITCODE) { throw 'Could not compile the Bolty launcher.' }
$shell = New-Object -ComObject WScript.Shell
foreach ($folder in 'DesktopDirectory', 'Programs') {
    $link = $shell.CreateShortcut((Join-Path ([Environment]::GetFolderPath($folder)) 'Bolty.lnk'))
    $link.TargetPath = $launcher
    $link.Arguments = '"{0}"' -f $node
    $link.WorkingDirectory = $profilePath
    $link.IconLocation = "$launcher,0"
    $link.WindowStyle = 1
    $link.Save()
}
