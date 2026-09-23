# Builds assets/images/notification-icon.png from the monochrome brand mark.
# Android draws the status-bar icon from the alpha channel only and tints it with
# `notification.color`, so the source must be white-on-transparent, tightly
# cropped and 96x96 — anything else renders as a white square or a tiny dot.

Add-Type -AssemblyName System.Drawing

$root = Split-Path -Parent $PSScriptRoot
$srcPath = Join-Path $root 'assets\images\android-icon-monochrome.png'
$outPath = Join-Path $root 'assets\images\notification-icon.png'

$src = [System.Drawing.Bitmap]::FromFile($srcPath)

# 1) Bounding box of the visible glyph
$minX = $src.Width; $minY = $src.Height; $maxX = -1; $maxY = -1
for ($y = 0; $y -lt $src.Height; $y++) {
  for ($x = 0; $x -lt $src.Width; $x++) {
    if ($src.GetPixel($x, $y).A -gt 8) {
      if ($x -lt $minX) { $minX = $x }
      if ($y -lt $minY) { $minY = $y }
      if ($x -gt $maxX) { $maxX = $x }
      if ($y -gt $maxY) { $maxY = $y }
    }
  }
}
if ($maxX -lt 0) { throw "Source image has no opaque pixels: $srcPath" }

$cropW = $maxX - $minX + 1
$cropH = $maxY - $minY + 1

# 2) Scale the glyph into a 96x96 canvas, keeping aspect ratio and safe padding
$canvas = 96
$target = 76
$scale = [Math]::Min($target / $cropW, $target / $cropH)
$drawW = [int][Math]::Round($cropW * $scale)
$drawH = [int][Math]::Round($cropH * $scale)
$offX = [int](($canvas - $drawW) / 2)
$offY = [int](($canvas - $drawH) / 2)

$dst = New-Object System.Drawing.Bitmap($canvas, $canvas, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$g = [System.Drawing.Graphics]::FromImage($dst)
$g.Clear([System.Drawing.Color]::Transparent)
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
$g.DrawImage($src, (New-Object System.Drawing.Rectangle($offX, $offY, $drawW, $drawH)), $minX, $minY, $cropW, $cropH, [System.Drawing.GraphicsUnit]::Pixel)
$g.Dispose()

# 3) Force every pixel to white, keeping the alpha channel
for ($y = 0; $y -lt $canvas; $y++) {
  for ($x = 0; $x -lt $canvas; $x++) {
    $a = $dst.GetPixel($x, $y).A
    $dst.SetPixel($x, $y, [System.Drawing.Color]::FromArgb($a, 255, 255, 255))
  }
}

$dst.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)
$dst.Dispose()
$src.Dispose()

Write-Output "Wrote $outPath (glyph ${cropW}x${cropH} -> ${drawW}x${drawH} on ${canvas}x${canvas})"
