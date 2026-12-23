#Requires -Version 5.1
<#
.SYNOPSIS
  Kill processes whose CWD (or command line) is under a WebDesign site directory.
  Used before physical delete so Agent/preview locks do not surface as user-facing EPERM.

  Safe denylist: Cursor / editors / explorer / antivirus / Deploy itself.
#>
param(
  [Parameter(Mandatory = $true)][string]$SiteDir,
  [int]$ExcludePid = 0
)

$ErrorActionPreference = 'SilentlyContinue'

try {
  $root = [System.IO.Path]::GetFullPath($SiteDir).TrimEnd('\', '/')
} catch {
  exit 0
}
if (-not $root -or -not (Test-Path -LiteralPath $root)) { exit 0 }
$rootPrefix = $root + '\'
$rootCmp = $root.ToLowerInvariant()

$denyNames = @(
  'cursor', 'code', 'code - insiders', 'devenv', 'explorer', 'searchindexer',
  'msmpeng', 'securityhealthservice', 'cizhenyu-deploy', 'powershell', 'pwsh',
  'windows terminal', 'windowsterminal', 'system', 'registry', 'csrss', 'services',
  'lsass', 'wininit', 'dwm'
)

Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Text;
public static class SiteCwdQuery {
  [DllImport("ntdll.dll")] static extern int NtQueryInformationProcess(IntPtr h, int i, ref PBI p, int s, out int r);
  [DllImport("kernel32.dll", SetLastError=true)] static extern IntPtr OpenProcess(uint a, bool i, int p);
  [DllImport("kernel32.dll", SetLastError=true)] static extern bool CloseHandle(IntPtr h);
  [DllImport("kernel32.dll", SetLastError=true)] static extern bool ReadProcessMemory(IntPtr h, IntPtr a, byte[] b, int s, out IntPtr r);
  [StructLayout(LayoutKind.Sequential)] struct PBI {
    public IntPtr Reserved1; public IntPtr PebBaseAddress; public IntPtr r2, r3, UniqueProcessId, r5;
  }
  public static string GetCwd(int pid) {
    IntPtr h = OpenProcess(0x0410, false, pid);
    if (h == IntPtr.Zero) return null;
    try {
      PBI pbi = new PBI(); int rl;
      if (NtQueryInformationProcess(h, 0, ref pbi, Marshal.SizeOf(pbi), out rl) != 0) return null;
      if (pbi.PebBaseAddress == IntPtr.Zero) return null;
      byte[] ptrBuf = new byte[8]; IntPtr nread;
      if (!ReadProcessMemory(h, IntPtr.Add(pbi.PebBaseAddress, 0x20), ptrBuf, 8, out nread)) return null;
      long procParams = BitConverter.ToInt64(ptrBuf, 0);
      if (procParams == 0) return null;
      byte[] us = new byte[16];
      if (!ReadProcessMemory(h, new IntPtr(procParams + 0x38), us, 16, out nread)) return null;
      short len = BitConverter.ToInt16(us, 0);
      long buf = BitConverter.ToInt64(us, 8);
      if (len <= 0 || len > 2048 || buf == 0) return null;
      byte[] path = new byte[len];
      if (!ReadProcessMemory(h, new IntPtr(buf), path, len, out nread)) return null;
      return Encoding.Unicode.GetString(path);
    } finally { CloseHandle(h); }
  }
}
'@ -ErrorAction SilentlyContinue

function Test-UnderSite([string]$path) {
  if ([string]::IsNullOrWhiteSpace($path)) { return $false }
  try {
    $full = [System.IO.Path]::GetFullPath($path.TrimEnd('\', '/')).ToLowerInvariant()
  } catch { return $false }
  return ($full -eq $rootCmp) -or ($full.StartsWith(($rootCmp + '\')))
}

$targets = New-Object 'System.Collections.Generic.HashSet[int]'

$allow = @('node', 'cmd', 'workerd', 'conhost', 'npm', 'pnpm', 'yarn', 'astro', 'vite', 'esbuild', 'wrangler')

Get-CimInstance Win32_Process | ForEach-Object {
  $procId = [int]$_.ProcessId
  if ($procId -le 0 -or $procId -eq $ExcludePid -or $procId -eq $PID) { return }
  $name = ([string]$_.Name).ToLowerInvariant()
  $base = $name -replace '\.exe$',''
  if ($denyNames -contains $base) { return }
  if ($allow -notcontains $base) { return }

  $cmd = [string]$_.CommandLine
  $cwdHit = $false
  try {
    $cwd = [SiteCwdQuery]::GetCwd($procId)
    if (Test-UnderSite $cwd) { $cwdHit = $true }
  } catch {}

  $cmdHit = $false
  if ($cmd -and $cmd.IndexOf($root, [System.StringComparison]::OrdinalIgnoreCase) -ge 0) {
    $cmdHit = $true
  }

  if (-not $cwdHit -and -not $cmdHit) { return }
  [void]$targets.Add($procId)
}

foreach ($procId in $targets) {
  & taskkill.exe /PID $procId /T /F 2>$null | Out-Null
}

exit 0
