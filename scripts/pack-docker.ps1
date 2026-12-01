param(
  [switch]$SkipBuild,
  [switch]$Install
)

$ErrorActionPreference = 'Stop'
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$nodeArgs = @((Join-Path $scriptDir 'pack-docker.mjs'))
if ($SkipBuild) { $nodeArgs += '--skip-build' }
if ($Install) { $nodeArgs += '--install' }

& node @nodeArgs
if ($LASTEXITCODE -ne 0) {
  exit $LASTEXITCODE
}
