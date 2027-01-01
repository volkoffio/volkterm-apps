# Prints what the page needs to choose a build and to say which models fit: NAME=VALUE lines.
param([string]$folder)
$system = Get-CimInstance Win32_OperatingSystem
"os=Windows"
$arch = if ($env:PROCESSOR_ARCHITEW6432) { $env:PROCESSOR_ARCHITEW6432 } else { $env:PROCESSOR_ARCHITECTURE }
"arch=$arch"
"memory=$([int64]$system.TotalVisibleMemorySize * 1024)"
"free=$((Get-Item $folder).PSDrive.Free)"
