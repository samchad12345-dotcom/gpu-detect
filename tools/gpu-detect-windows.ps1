# GPU Detect for Windows.
# Reads graphics adapter information that Windows already stores. It only reads:
# it does not install, change, download, or send anything, and it needs no administrator rights.
#
# If you run it, start it the normal way, for example from PowerShell in the folder that contains it:
#   .\gpu-detect-windows.ps1
# Windows PowerShell blocks script files by default, and downloaded scripts can be blocked or warned about.
# If Windows does not allow the script to run, do not change execution policy, SmartScreen, antivirus,
# or any other protection. Use the built-in Windows tools instead (no download needed):
#   - Task Manager > Performance > GPU: graphics name, driver version, dedicated and shared GPU memory.
#   - dxdiag (press Windows+R, type dxdiag): Display tab shows name, chip type, display memory, driver.
#   - Device Manager > Display adapters: the adapter name Windows uses.
# You can open this file in Notepad to read it; it only reads hardware information.
#
# Optional: -Json prints raw JSON instead of the readable report.
# Keep pci-ids-gpu.json in the data folder (../data) or next to this script so PCI IDs are shown as chip, board, and brand names.
# pci-ids-gpu.json comes from the PCI ID Project's pci.ids (BSD-3-Clause option); see PCI-IDS-NOTICE.txt
# and LICENSE-BSD-3-Clause.txt (both in the data folder).
# This script has not been tested on a Windows computer.

param([switch]$Json)

$ErrorActionPreference = 'SilentlyContinue'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$db = $null
$dbPath = Join-Path $here 'pci-ids-gpu.json'
if (-not (Test-Path $dbPath)) { $dbPath = Join-Path $here '..\data\pci-ids-gpu.json' }
if (Test-Path $dbPath) { try { $db = Get-Content $dbPath -Raw | ConvertFrom-Json } catch { $db = $null } }

function Get-DbValue($obj, $key) {
  if ($null -eq $obj) { return $null }
  $prop = $obj.PSObject.Properties[$key]
  if ($prop) { return $prop.Value } else { return $null }
}

function Convert-MemoryBytes($v) {
  if ($null -eq $v) { return $null }
  if ($v -is [byte[]]) {
    if ($v.Length -eq 8) { return [BitConverter]::ToUInt64($v, 0) }
    if ($v.Length -eq 4) { return [uint64][BitConverter]::ToUInt32($v, 0) }
    return $null
  }
  if ($v -is [string]) { return $null }
  try { $n = [uint64]$v; if ($n -gt 0) { return $n } else { return $null } } catch { return $null }
}

# Dedicated video memory from the display-class registry (64-bit value, correct above 4 GB).
$classKey = 'HKLM:\SYSTEM\CurrentControlSet\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}'
$reg = @{}
Get-ChildItem $classKey | Where-Object { $_.PSChildName -match '^\d{4}$' } | ForEach-Object {
  $p = Get-ItemProperty $_.PSPath
  $match = $p.'MatchingDeviceId'
  if ($match) {
    # Use only the 64-bit value. HardwareInformation.MemorySize is often a 4-byte binary (REG_BINARY)
    # value and is limited to 4 GB, so it is not used; a missing value is reported as "not reported".
    $qw = Convert-MemoryBytes $p.'HardwareInformation.qwMemorySize'
    $key = $match.ToLower()
    if (-not $reg.ContainsKey($key)) { $reg[$key] = @{ bytes = $qw; desc = $p.'DriverDesc' } }
  }
}

$adapters = @(Get-CimInstance Win32_VideoController | ForEach-Object {
  $pnp = [string]$_.PNPDeviceID
  $ven = if ($pnp -match 'VEN_([0-9A-Fa-f]{4})') { $matches[1].ToLower() } else { $null }
  $dev = if ($pnp -match 'DEV_([0-9A-Fa-f]{4})') { $matches[1].ToLower() } else { $null }
  $sv = $null; $sd = $null
  if ($pnp -match 'SUBSYS_([0-9A-Fa-f]{4})([0-9A-Fa-f]{4})') { $sd = $matches[1].ToLower(); $sv = $matches[2].ToLower() }
  $bytes = $null
  foreach ($k in $reg.Keys) { if ($ven -and $dev -and $k -like "*ven_$ven*" -and $k -like "*dev_$dev*") { $bytes = $reg[$k].bytes } }

  $chip = $null; $maker = $null; $board = $null; $brand = $null; $note = $null
  if ($db -and $ven) {
    $maker = Get-DbValue $db.vendors $ven
    $chip = Get-DbValue (Get-DbValue $db.devices $ven) $dev
  }
  if ($sv -and $sd -and $sv -ne '0000') {
    if ($db) { $board = Get-DbValue (Get-DbValue $db.subsystems ($ven + ':' + $dev)) ($sv + ':' + $sd) }
    if ($sv -ne $ven -and $db) { $brand = Get-DbValue $db.vendors $sv }
    if (-not $board) { $note = 'This subsystem ID is not listed in pci.ids, so the exact board model is not identified.' }
    if ($sv -eq $ven) { $note = (($note + ' ') -replace '^ \s*', '') + 'The subsystem vendor is the chip maker, which is common for reference cards and laptops, so the board brand is not identified.' }
  } else {
    $note = 'The adapter does not report a PCI subsystem ID, so the board model and brand are not identified.'
  }

  [pscustomobject]@{
    windows_name            = $_.Name
    chip_name               = $chip
    chip_maker              = $maker
    pci_id                  = if ($ven) { $ven + ':' + $dev } else { $null }
    board_model             = $board
    card_brand              = $brand
    subsystem_id            = if ($sv) { $sv + ':' + $sd } else { $null }
    board_note              = $note
    dedicated_video_memory  = if ($bytes) { '{0:N1} GB' -f ([double]$bytes / 1GB) } else { $null }
    driver_version          = $_.DriverVersion
    driver_date             = if ($_.DriverDate) { ([datetime]$_.DriverDate).ToString('yyyy-MM-dd') } else { $null }
    status                  = $_.Status
    pnp_device_id           = $pnp
  }
})

$nv = $null
$nvsmi = Get-Command nvidia-smi -ErrorAction SilentlyContinue
$nvPath = if ($nvsmi) { $nvsmi.Source } elseif (Test-Path "$env:ProgramFiles\NVIDIA Corporation\NVSMI\nvidia-smi.exe") { "$env:ProgramFiles\NVIDIA Corporation\NVSMI\nvidia-smi.exe" } elseif (Test-Path "$env:SystemRoot\System32\nvidia-smi.exe") { "$env:SystemRoot\System32\nvidia-smi.exe" } else { $null }
if ($nvPath) {
  $nv = @(& $nvPath --query-gpu=name,memory.total,driver_version,clocks.max.gr,clocks.max.mem,vbios_version --format=csv,noheader,nounits | ForEach-Object {
    $a = $_ -split ',\s*'
    [pscustomobject]@{ name = $a[0]; memory_mib = $a[1]; driver = $a[2]; max_gpu_clock_mhz = $a[3]; max_memory_clock_mhz = $a[4]; video_bios = $a[5] }
  })
}

$notes = @(
  'Integrated Intel and AMD graphics use shared system memory, so dedicated video memory can be small or missing. The amount they can use depends on system memory and settings.',
  'pci.ids chip names can cover more than one retail model. The board model is shown only when the subsystem ID is listed.',
  'On a laptop, the subsystem vendor is often the laptop maker, not a graphics card brand.',
  'Maximum clock speeds are shown only from nvidia-smi when the NVIDIA driver installed it. Current clocks and temperature are not collected.',
  'Some virtual display adapters (for example remote desktop adapters) can appear in this list.'
)

$report = [pscustomobject]@{
  tool = 'GPU Detect for Windows'
  windows = (Get-CimInstance Win32_OperatingSystem).Caption
  pci_database = if ($db) { 'pci-ids-gpu.json (pci.ids 2026.12.20)' } else { 'not found in ../data or next to this script; PCI IDs are shown without names' }
  graphics_adapters = $adapters
  nvidia_smi = $nv
  notes = $notes
}

if ($Json) { $report | ConvertTo-Json -Depth 5; return }

"GPU Detect for Windows"
"==========================================="
"Windows: " + $report.windows
"PCI name database: " + $report.pci_database
""
"Graphics adapters found: " + $adapters.Count
$i = 0
foreach ($a in $adapters) {
  $i++
  ""
  "Graphics adapter $i"
  "  Name in Windows:      " + $a.windows_name
  if ($a.pci_id) {
    "  Chip:                 " + $(if ($a.chip_name) { $a.chip_name } else { 'not listed in pci.ids' })
    "  Chip maker:           " + $(if ($a.chip_maker) { $a.chip_maker } else { 'unknown' })
    "  PCI ID:               " + $a.pci_id
    "  Board model:          " + $(if ($a.board_model) { $a.board_model } else { 'not identified' })
    "  Card brand:           " + $(if ($a.card_brand) { $a.card_brand } else { 'not identified' })
    if ($a.subsystem_id) { "  Subsystem ID:         " + $a.subsystem_id }
    if ($a.board_note) { "  Note:                 " + $a.board_note }
  }
  "  Dedicated memory:     " + $(if ($a.dedicated_video_memory) { $a.dedicated_video_memory } else { 'not reported' })
  "  Driver version:       " + $a.driver_version + $(if ($a.driver_date) { ' (' + $a.driver_date + ')' } else { '' })
  "  Status:               " + $a.status
}
if ($nv) {
  ""
  "NVIDIA driver report (nvidia-smi)"
  foreach ($n in $nv) {
    "  Name:                 " + $n.name
    "  Memory:               " + $n.memory_mib + " MiB"
    "  Driver version:       " + $n.driver
    "  Max GPU / memory clock: " + $n.max_gpu_clock_mhz + " / " + $n.max_memory_clock_mhz + " MHz"
    "  Video BIOS:           " + $n.video_bios
  }
}
""
"Notes"
foreach ($n in $notes) { "  - " + $n }
