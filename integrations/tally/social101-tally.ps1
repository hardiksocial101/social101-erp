# Social101 Tally connector.
#
# Run this on the computer (or cloud server) where TallyPrime is open. It reads ledgers and
# vouchers from Tally and sends them to the Social101 app. It never changes anything in Tally,
# and it only makes outgoing connections: do not open Tally's port to the internet.
#
# Before the first run:
#   1. In TallyPrime, turn on the HTTP server (F1 Help > Settings > Connectivity >
#      Client/Server configuration: TallyPrime acts as "Both", port 9000) and open the company.
#   2. In the app, open Tally sync, create a connector key, and save it in a file called
#      social101-key.txt in the same folder as this script.
#
# Run once to try it:
#   powershell -ExecutionPolicy Bypass -File .\social101-tally.ps1
#
# Then run it every hour:
#   powershell -ExecutionPolicy Bypass -File .\social101-tally.ps1 -Install

param(
  [string]$AppUrl = "https://app.social101.in",
  [string]$TallyUrl = "http://localhost:9000",
  [switch]$Install
)

$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$log = Join-Path $here "social101-tally.log"

function Say($text) {
  $line = "{0}  {1}" -f (Get-Date -Format "yyyy-MM-dd HH:mm:ss"), $text
  Write-Host $line
  Add-Content -Path $log -Value $line
}

if ($Install) {
  try {
    $arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$($MyInvocation.MyCommand.Path)`" -AppUrl $AppUrl -TallyUrl $TallyUrl"
    $action = New-ScheduledTaskAction -Execute "powershell.exe" -Argument $arguments
    $trigger = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(5) -RepetitionInterval (New-TimeSpan -Hours 1)
    Register-ScheduledTask -TaskName "Social101 Tally sync" -Action $action -Trigger $trigger -Force | Out-Null
    Say "Scheduled to run every hour while you stay signed in to this computer."
    exit 0
  } catch {
    Say "Could not create the scheduled task: $($_.Exception.Message)"
    exit 1
  }
}

try {
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  $keyFile = Join-Path $here "social101-key.txt"
  if (-not (Test-Path $keyFile)) { throw "social101-key.txt is missing. Save the connector key from the app in it." }
  $headers = @{ Authorization = "Bearer " + (Get-Content $keyFile -Raw).Trim() }

  $job = Invoke-RestMethod -Uri "$AppUrl/api/tally/jobs" -Headers $headers -TimeoutSec 60

  $replies = @{}
  foreach ($request in $job.requests) {
    try {
      $answer = Invoke-WebRequest -Uri $TallyUrl -Method Post -Body ([Text.Encoding]::UTF8.GetBytes($request.xml)) -ContentType "text/xml; charset=utf-8" -UseBasicParsing -TimeoutSec 600
    } catch {
      throw "Tally did not answer at $TallyUrl. Is TallyPrime open with the company loaded and its HTTP server on? ($($_.Exception.Message))"
    }
    # Sent on exactly as received, so the app can read whichever text encoding Tally used.
    $replies[$request.kind] = [Convert]::ToBase64String($answer.RawContentStream.ToArray())
  }

  $body = @{ ledgers = $replies["ledgers"]; vouchers = $replies["vouchers"] } | ConvertTo-Json -Compress
  $result = Invoke-RestMethod -Uri "$AppUrl/api/tally/sync" -Method Post -Headers $headers -ContentType "application/json" -Body $body -TimeoutSec 600
  Say $result.message
} catch {
  $detail = $_.Exception.Message
  if ($_.ErrorDetails.Message) { $detail = $_.ErrorDetails.Message }
  Say "Sync failed: $detail"
  exit 1
}
