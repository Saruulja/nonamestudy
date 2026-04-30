param(
  [Parameter(Mandatory = $true)]
  [string]$ImagePath,

  [string]$OutputPath = ""
)

$ErrorActionPreference = "Stop"

Add-Type -AssemblyName System.Runtime.WindowsRuntime

$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.IRandomAccessStream, Windows.Storage.Streams, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.SoftwareBitmap, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Media.Ocr.OcrResult, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Globalization.Language, Windows.Foundation, ContentType = WindowsRuntime]

function Get-AsyncResult {
  param(
    [Parameter(Mandatory = $true)]
    [object]$Operation,

    [Parameter(Mandatory = $true)]
    [Type]$ResultType
  )

  $method = [System.WindowsRuntimeSystemExtensions].GetMethods() |
    Where-Object {
      $_.Name -eq "AsTask" -and
      $_.IsGenericMethodDefinition -and
      $_.GetGenericArguments().Count -eq 1 -and
      $_.GetParameters().Count -eq 1
    } |
    Select-Object -First 1

  if (-not $method) {
    throw "Could not find a compatible Windows Runtime task bridge."
  }

  $genericMethod = $method.MakeGenericMethod(@($ResultType))
  $task = $genericMethod.Invoke($null, @($Operation))
  return $task.GetAwaiter().GetResult()
}

function Get-OcrEngine {
  $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
  if ($engine) {
    return $engine
  }

  return [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage(
    [Windows.Globalization.Language]::new("en-US")
  )
}

$resolvedPath = (Resolve-Path -LiteralPath $ImagePath).Path
$storageFile = Get-AsyncResult -Operation ([Windows.Storage.StorageFile]::GetFileFromPathAsync($resolvedPath)) -ResultType ([Windows.Storage.StorageFile])
$stream = Get-AsyncResult -Operation ($storageFile.OpenAsync([Windows.Storage.FileAccessMode]::Read)) -ResultType ([Windows.Storage.Streams.IRandomAccessStream])

try {
  $decoder = Get-AsyncResult -Operation ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) -ResultType ([Windows.Graphics.Imaging.BitmapDecoder])
  $softwareBitmap = Get-AsyncResult -Operation ($decoder.GetSoftwareBitmapAsync()) -ResultType ([Windows.Graphics.Imaging.SoftwareBitmap])

  if (
    $softwareBitmap.BitmapPixelFormat -ne [Windows.Graphics.Imaging.BitmapPixelFormat]::Gray8 -or
    $softwareBitmap.BitmapAlphaMode -ne [Windows.Graphics.Imaging.BitmapAlphaMode]::Ignore
  ) {
    $softwareBitmap = [Windows.Graphics.Imaging.SoftwareBitmap]::Convert(
      $softwareBitmap,
      [Windows.Graphics.Imaging.BitmapPixelFormat]::Gray8,
      [Windows.Graphics.Imaging.BitmapAlphaMode]::Ignore
    )
  }

  $engine = Get-OcrEngine
  if (-not $engine) {
    throw "Windows OCR engine is not available on this device."
  }

  $ocrResult = Get-AsyncResult -Operation ($engine.RecognizeAsync($softwareBitmap)) -ResultType ([Windows.Media.Ocr.OcrResult])
  $payload = @{
    text = $ocrResult.Text
    lineCount = @($ocrResult.Lines).Count
  } | ConvertTo-Json -Compress

  if ($OutputPath) {
    [System.IO.File]::WriteAllText($OutputPath, $payload, [System.Text.Encoding]::UTF8)
  } else {
    Write-Output $payload
  }
} finally {
  if ($stream) {
    $stream.Dispose()
  }
}
