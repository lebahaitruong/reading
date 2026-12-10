param(
  [int]$Port = 8787,
  [switch]$OpenBrowser
)

$Root = Join-Path $PSScriptRoot "web"
$FullRoot = [System.IO.Path]::GetFullPath($Root)

$MimeTypes = @{
  ".html" = "text/html; charset=utf-8"
  ".css"  = "text/css; charset=utf-8"
  ".js"   = "application/javascript; charset=utf-8"
  ".mjs"  = "application/javascript; charset=utf-8"
  ".json" = "application/json; charset=utf-8"
  ".svg"  = "image/svg+xml"
  ".png"  = "image/png"
  ".jpg"  = "image/jpeg"
  ".ico"  = "image/x-icon"
  ".woff2"= "font/woff2"
}

# Bind dual-stack (supports both IPv4 127.0.0.1 and IPv6 ::1 for localhost)
try {
  $Listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::IPv6Any, $Port)
  $Listener.Server.DualMode = $true
  $Listener.Start()
} catch {
  $Listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, $Port)
  $Listener.Start()
}

Write-Host "OratorLab server dang chay tai: http://localhost:$Port/  (hoac http://127.0.0.1:$Port/)" -ForegroundColor Cyan
Write-Host "Giu cua so nay mo khi su dung trang web. Nhan Ctrl+C de dung." -ForegroundColor Gray

if ($OpenBrowser) {
  Start-Process "http://localhost:$Port/"
}

try {
  while ($true) {
    $Client = $Listener.AcceptTcpClient()
    try {
      $Stream = $Client.GetStream()
      $Stream.ReadTimeout = 3000
      $Reader = New-Object System.IO.StreamReader($Stream, [System.Text.Encoding]::ASCII, $false, 1024, $true)
      $RequestLine = $Reader.ReadLine()
      if ([string]::IsNullOrWhiteSpace($RequestLine)) {
        $Client.Close()
        continue
      }

      while ($true) {
        $Line = $Reader.ReadLine()
        if ([string]::IsNullOrEmpty($Line)) { break }
      }

      $Parts = $RequestLine.Split(' ')
      $RawUrl = if ($Parts.Length -ge 2) { $Parts[1] } else { "/" }
      $PathOnly = ($RawUrl -split '\?')[0]
      $RelPath = [System.Uri]::UnescapeDataString($PathOnly.TrimStart('/'))
      if ([string]::IsNullOrWhiteSpace($RelPath)) { $RelPath = "index.html" }

      $SafePath = Join-Path $FullRoot ($RelPath -replace '/', '\')
      $FullTarget = [System.IO.Path]::GetFullPath($SafePath)

      if (-not $FullTarget.StartsWith($FullRoot, [System.StringComparison]::OrdinalIgnoreCase)) {
        $Body = [System.Text.Encoding]::UTF8.GetBytes("403 Forbidden")
        $Header = "HTTP/1.1 403 Forbidden`r`nContent-Type: text/plain; charset=utf-8`r`nContent-Length: $($Body.Length)`r`nConnection: close`r`n`r`n"
        $HeaderBytes = [System.Text.Encoding]::ASCII.GetBytes($Header)
        $Stream.Write($HeaderBytes, 0, $HeaderBytes.Length)
        $Stream.Write($Body, 0, $Body.Length)
      } elseif (Test-Path $FullTarget -PathType Leaf) {
        $Ext = [System.IO.Path]::GetExtension($FullTarget).ToLowerInvariant()
        $ContentType = if ($MimeTypes.ContainsKey($Ext)) { $MimeTypes[$Ext] } else { "application/octet-stream" }
        $Body = [System.IO.File]::ReadAllBytes($FullTarget)
        $Header = "HTTP/1.1 200 OK`r`nContent-Type: $ContentType`r`nContent-Length: $($Body.Length)`r`nCache-Control: no-cache`r`nConnection: close`r`n`r`n"
        $HeaderBytes = [System.Text.Encoding]::ASCII.GetBytes($Header)
        $Stream.Write($HeaderBytes, 0, $HeaderBytes.Length)
        $Stream.Write($Body, 0, $Body.Length)
      } else {
        $Body = [System.Text.Encoding]::UTF8.GetBytes("404 Not Found")
        $Header = "HTTP/1.1 404 Not Found`r`nContent-Type: text/plain; charset=utf-8`r`nContent-Length: $($Body.Length)`r`nConnection: close`r`n`r`n"
        $HeaderBytes = [System.Text.Encoding]::ASCII.GetBytes($Header)
        $Stream.Write($HeaderBytes, 0, $HeaderBytes.Length)
        $Stream.Write($Body, 0, $Body.Length)
      }
      $Stream.Flush()
    } catch {
      # Ignore aborted client connections
    } finally {
      $Client.Close()
    }
  }
} finally {
  $Listener.Stop()
}
