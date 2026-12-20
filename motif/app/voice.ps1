$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot)
New-Item -ItemType Directory -Force voice | Out-Null
function Get-MotifVoiceFile($uri, $file) {
    curl.exe -fsSL --retry 2 $uri -o "voice/$file"
    if ($LASTEXITCODE) {throw "Download failed: $file"}
}
Get-MotifVoiceFile 'https://github.com/rhasspy/piper/releases/download/2023.11.14-2/piper_windows_amd64.zip' 'piper.zip'
Expand-Archive voice/piper.zip voice -Force
foreach ($f in 'MODEL_CARD','fr_FR-siwis-medium.onnx.json','fr_FR-siwis-medium.onnx') {
    Get-MotifVoiceFile "https://huggingface.co/rhasspy/piper-voices/resolve/main/fr/fr_FR/siwis/medium/$f" $f
}
# Piper for Windows accepts only single-codepoint phoneme keys.
node -e "const fs=require('fs'),v=JSON.parse(fs.readFileSync('voice/fr_FR-siwis-medium.onnx.json'));for(let k of Object.keys(v.phoneme_id_map))if([...k].length!==1)delete v.phoneme_id_map[k];fs.writeFileSync('voice/config.json',JSON.stringify(v))"
