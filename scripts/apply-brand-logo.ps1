# Generates Expo app icons / splash / favicon / notification icon from assets/logo.png.
# Source logo is 1536x1024 (landscape) on black — we square-pad it for store icons.

Add-Type -AssemblyName System.Drawing

$root = Split-Path -Parent $PSScriptRoot
$srcPath = Join-Path $root 'assets\logo.png'
$imgDir = Join-Path $root 'assets\images'

if (-not (Test-Path $srcPath)) { throw "Missing source logo: $srcPath" }
New-Item -ItemType Directory -Force -Path $imgDir | Out-Null

$src = [System.Drawing.Bitmap]::FromFile($srcPath)

function New-Canvas([int]$size, [System.Drawing.Color]$bg) {
  $bmp = New-Object System.Drawing.Bitmap($size, $size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.Clear($bg)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  return @{ Bmp = $bmp; G = $g }
}

function Draw-Contain($g, $srcImg, [int]$canvas, [double]$fill = 0.88) {
  $maxW = [int]($canvas * $fill)
  $maxH = [int]($canvas * $fill)
  $scale = [Math]::Min($maxW / $srcImg.Width, $maxH / $srcImg.Height)
  $dw = [int][Math]::Round($srcImg.Width * $scale)
  $dh = [int][Math]::Round($srcImg.Height * $scale)
  $x = [int](($canvas - $dw) / 2)
  $y = [int](($canvas - $dh) / 2)
  $g.DrawImage($srcImg, $x, $y, $dw, $dh)
}

function Save-Png($bmp, $path) {
  $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
  Write-Output "Wrote $path ($($bmp.Width)x$($bmp.Height))"
}

$black = [System.Drawing.Color]::FromArgb(255, 0, 0, 0)
$transparent = [System.Drawing.Color]::Transparent

# 1) Main app icon 1024x1024 (home screen)
$c = New-Canvas 1024 $black
Draw-Contain $c.G $src 1024 0.92
$c.G.Dispose()
Save-Png $c.Bmp (Join-Path $imgDir 'icon.png')
$c.Bmp.Dispose()

# 2) Android adaptive foreground — keep safe zone (~66% center)
$c = New-Canvas 1024 $black
Draw-Contain $c.G $src 1024 0.66
$c.G.Dispose()
Save-Png $c.Bmp (Join-Path $imgDir 'android-icon-foreground.png')
$c.Bmp.Dispose()

# 3) Android adaptive background — solid black matching the logo plate
$c = New-Canvas 1024 $black
$c.G.Dispose()
Save-Png $c.Bmp (Join-Path $imgDir 'android-icon-background.png')
$c.Bmp.Dispose()

# 4) Splash mark, and the same mark for the opening screen, which starts exactly where the splash ends.
#    Both without a background. The mark is 70% of the splash picture, so it fits the circle Android 12+ cuts;
#    components/startup/LogoMark.jsx draws it at the same size (app.json imageWidth x 0.7).
$markRect = New-Object System.Drawing.Rectangle(424, 192, 718, 652)
$c = New-Canvas 1024 $transparent
$mw = 717; $mh = [int][Math]::Round($mw * $markRect.Height / $markRect.Width)
$c.G.DrawImage($src, (New-Object System.Drawing.Rectangle([int]((1024 - $mw) / 2), [int]((1024 - $mh) / 2), $mw, $mh)), $markRect, [System.Drawing.GraphicsUnit]::Pixel)
$c.G.Dispose()
Save-Png $c.Bmp (Join-Path $imgDir 'splash-icon.png')
$c.Bmp.Dispose()

$mark = New-Object System.Drawing.Bitmap(560, 508, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$mg = [System.Drawing.Graphics]::FromImage($mark)
$mg.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$mg.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
$mg.DrawImage($src, (New-Object System.Drawing.Rectangle(0, 0, 560, 508)), $markRect, [System.Drawing.GraphicsUnit]::Pixel)
$mg.Dispose()
Save-Png $mark (Join-Path $imgDir 'logo-mark.png')
$mark.Dispose()

# 5) Favicon
$c = New-Canvas 196 $black
Draw-Contain $c.G $src 196 0.9
$c.G.Dispose()
Save-Png $c.Bmp (Join-Path $imgDir 'favicon.png')
$c.Bmp.Dispose()

# 6/7) Monochrome + notification — work on a downscaled copy (pixel loops are slow at full res)
$smallW = 384
$smallH = [int][Math]::Round($src.Height * ($smallW / $src.Width))
$small = New-Object System.Drawing.Bitmap($smallW, $smallH, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$sg = [System.Drawing.Graphics]::FromImage($small)
$sg.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$sg.DrawImage($src, 0, 0, $smallW, $smallH)
$sg.Dispose()

$monoSrc = New-Object System.Drawing.Bitmap($smallW, $smallH, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
for ($y = 0; $y -lt $smallH; $y++) {
  for ($x = 0; $x -lt $smallW; $x++) {
    $p = $small.GetPixel($x, $y)
    $lum = [int](0.299 * $p.R + 0.587 * $p.G + 0.114 * $p.B)
    if ($lum -lt 18) {
      $monoSrc.SetPixel($x, $y, [System.Drawing.Color]::Transparent)
    } else {
      $a = [Math]::Min(255, [Math]::Max(0, $lum + 40))
      $monoSrc.SetPixel($x, $y, [System.Drawing.Color]::FromArgb($a, 255, 255, 255))
    }
  }
}
$small.Dispose()

$c = New-Canvas 1024 $transparent
Draw-Contain $c.G $monoSrc 1024 0.66
$c.G.Dispose()
Save-Png $c.Bmp (Join-Path $imgDir 'android-icon-monochrome.png')
$c.Bmp.Dispose()

$c = New-Canvas 96 $transparent
Draw-Contain $c.G $monoSrc 96 0.82
$c.G.Dispose()
Save-Png $c.Bmp (Join-Path $imgDir 'notification-icon.png')
$c.Bmp.Dispose()

$monoSrc.Dispose()
$src.Dispose()

Write-Output 'Done — all Expo icons regenerated from assets/logo.png'
