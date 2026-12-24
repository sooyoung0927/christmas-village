# 배포된 D1(소원·편지·랭킹·지표)을 backups/ 에 SQL 파일로 저장한다. 읽기만 한다.
# 작업 스케줄러 'ChristmasVillageBackup'이 문 닫은 뒤(2026-12-27) 한 번 실행한다.
# 직접 실행: powershell -ExecutionPolicy Bypass -File scripts/backup-d1.ps1
$root = Split-Path $PSScriptRoot -Parent
$name = "d1-$(Get-Date -Format 'yyyyMMdd-HHmm').sql"
$out = Join-Path $root "backups/$name"
$log = Join-Path $root 'backups/backup.log'
Set-Location (Join-Path $root 'server')
$text = & npx.cmd wrangler d1 export christmas-village --remote --output "../backups/$name" 2>&1 | Out-String
$ok = ($LASTEXITCODE -eq 0) -and (Test-Path $out) -and (Select-String -Path $out -Pattern 'INSERT INTO "?wishes"?' -Quiet)
$result = if ($ok) { "OK $name" } else { "FAIL $text" }
Add-Content -Path $log -Value "$(Get-Date -Format s) $result" -Encoding UTF8
if (-not $ok) { exit 1 }
