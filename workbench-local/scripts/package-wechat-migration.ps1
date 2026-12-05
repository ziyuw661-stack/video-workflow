param(
  [Parameter(Mandatory=$true)][string]$ArchiveDirectory,
  [Parameter(Mandatory=$true)][string]$OutputDirectory
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression
$dataName = 'orin-personal-migration-2026-12-05.tar.gz'
$codeName = 'orin-source-2026-12-05.tar.gz'
$data = Join-Path $ArchiveDirectory $dataName
$code = Join-Path $ArchiveDirectory $codeName
if (!(Test-Path -LiteralPath $data -PathType Leaf) -or !(Test-Path -LiteralPath $code -PathType Leaf)) { throw '原始迁移包不存在' }
if (Test-Path -LiteralPath $OutputDirectory) { throw '输出目录已经存在，拒绝覆盖' }
$chunkSize = 78MB
$count = [int][Math]::Ceiling((Get-Item -LiteralPath $data).Length / $chunkSize)
$manifest = @{data=$dataName;data_sha256=(Get-FileHash -LiteralPath $data -Algorithm SHA256).Hash.ToLower();code=$codeName;code_sha256=(Get-FileHash -LiteralPath $code -Algorithm SHA256).Hash.ToLower();parts=$count} | ConvertTo-Json
$readme = @"
ORIN 微信迁移包。把全部 $count 个 ZIP 发到自己的微信文件传输助手，在 Mac 上全部下载到 ~/Downloads。
Mac 终端运行：
mkdir -p "`$HOME/Downloads/ORIN-parts"
for f in "`$HOME"/Downloads/ORIN-WeChat-*.zip; do unzip -o "`$f" -d "`$HOME/Downloads/ORIN-parts"; done
cat "`$HOME"/Downloads/ORIN-parts/$dataName.part* > "`$HOME/Downloads/$dataName"
shasum -a 256 "`$HOME/Downloads/$dataName" "`$HOME/Downloads/ORIN-parts/$codeName"
哈希必须等于 manifest.json 中的值。数据包含私有账号与授权文件，不要发给别人。
"@
New-Item -ItemType Directory -Path $OutputDirectory | Out-Null
$inputStream = [System.IO.File]::OpenRead($data)
$buffer = New-Object byte[] (1MB)
try {
  for ($index=1; $index -le $count; $index++) {
    $zipPath = Join-Path $OutputDirectory ('ORIN-WeChat-{0:D2}.zip' -f $index)
    $fileStream = [System.IO.File]::Open($zipPath,[System.IO.FileMode]::CreateNew)
    $zip = [System.IO.Compression.ZipArchive]::new($fileStream,[System.IO.Compression.ZipArchiveMode]::Create,$false)
    try {
      $partName = ('{0}.part{1:D2}' -f $dataName,$index)
      $entry = $zip.CreateEntry($partName,[System.IO.Compression.CompressionLevel]::NoCompression)
      $entryStream = $entry.Open()
      try {
        $remaining = [Math]::Min($chunkSize,$inputStream.Length-$inputStream.Position)
        while ($remaining -gt 0) {
          $size = [int][Math]::Min($buffer.Length,$remaining)
          $read = $inputStream.Read($buffer,0,$size)
          if ($read -le 0) { throw '读取源文件时中断' }
          $entryStream.Write($buffer,0,$read)
          $remaining -= $read
        }
      } finally { $entryStream.Dispose() }
      if ($index -eq 1) {
        $codeEntry = $zip.CreateEntry($codeName,[System.IO.Compression.CompressionLevel]::NoCompression)
        $codeStream = $codeEntry.Open()
        $codeInput = [System.IO.File]::OpenRead($code)
        try { $codeInput.CopyTo($codeStream) } finally { $codeInput.Dispose(); $codeStream.Dispose() }
      }
      foreach ($item in @(@('manifest.json',$manifest),@('README-Mac.txt',$readme))) {
        $textEntry = $zip.CreateEntry($item[0],[System.IO.Compression.CompressionLevel]::NoCompression)
        $textStream = $textEntry.Open()
        try { $bytes=[System.Text.Encoding]::UTF8.GetBytes($item[1]); $textStream.Write($bytes,0,$bytes.Length) } finally { $textStream.Dispose() }
      }
    } finally { $zip.Dispose() }
    if ((Get-Item -LiteralPath $zipPath).Length -ge 95MB) { throw "单卷过大：$zipPath" }
  }
  if ($inputStream.Position -ne $inputStream.Length) { throw '没有覆盖完整数据包' }
} finally { $inputStream.Dispose() }
$verify = Join-Path $OutputDirectory 'verify-reassembled.tmp'
$verifyStream = [System.IO.File]::Open($verify,[System.IO.FileMode]::CreateNew)
try {
  for ($index=1; $index -le $count; $index++) {
    $zipPath = Join-Path $OutputDirectory ('ORIN-WeChat-{0:D2}.zip' -f $index)
    $zip = [System.IO.Compression.ZipFile]::OpenRead($zipPath)
    try {
      $part = $zip.GetEntry(('{0}.part{1:D2}' -f $dataName,$index))
      if (!$part) { throw "分卷缺失：$index" }
      $partStream = $part.Open()
      try { $partStream.CopyTo($verifyStream) } finally { $partStream.Dispose() }
    } finally { $zip.Dispose() }
  }
} finally { $verifyStream.Dispose() }
try {
  if ((Get-FileHash -LiteralPath $verify -Algorithm SHA256).Hash.ToLower() -ne ($manifest | ConvertFrom-Json).data_sha256) { throw '分卷重组 SHA-256 校验失败' }
} finally { Remove-Item -LiteralPath $verify -Force }
[pscustomobject]@{Parts=$count;MaxBytes=(Get-ChildItem -LiteralPath $OutputDirectory -File | Measure-Object Length -Maximum).Maximum;DataSha256=($manifest | ConvertFrom-Json).data_sha256}
