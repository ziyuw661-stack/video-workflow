Add-Type -AssemblyName System.Drawing

$size = 1024
$bitmap = [System.Drawing.Bitmap]::new($size, $size)
$graphics = [System.Drawing.Graphics]::FromImage($bitmap)
$graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$graphics.Clear([System.Drawing.Color]::White)

$navy = [System.Drawing.SolidBrush]::new([System.Drawing.ColorTranslator]::FromHtml('#0F172A'))
$blue = [System.Drawing.SolidBrush]::new([System.Drawing.ColorTranslator]::FromHtml('#2563EB'))
$white = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::White)

try {
    $graphics.FillEllipse($navy, 182, 182, 660, 660)
    $graphics.FillEllipse($white, 302, 302, 420, 420)

    $gap = [System.Drawing.Point[]]@(
        [System.Drawing.Point]::new(550, 146),
        [System.Drawing.Point]::new(850, 146),
        [System.Drawing.Point]::new(850, 436),
        [System.Drawing.Point]::new(680, 354),
        [System.Drawing.Point]::new(550, 410)
    )
    $graphics.FillPolygon($white, $gap)

    $play = [System.Drawing.Point[]]@(
        [System.Drawing.Point]::new(580, 194),
        [System.Drawing.Point]::new(580, 402),
        [System.Drawing.Point]::new(790, 298)
    )
    $graphics.FillPolygon($blue, $play)

    $output = Join-Path $PSScriptRoot 'orin-app-icon.png'
    $bitmap.Save($output, [System.Drawing.Imaging.ImageFormat]::Png)
    Write-Output $output
}
finally {
    $graphics.Dispose()
    $bitmap.Dispose()
    $navy.Dispose()
    $blue.Dispose()
    $white.Dispose()
}
