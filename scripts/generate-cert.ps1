# Generate self-signed certificates for local HTTPS development
# Run this script once: .\scripts\generate-cert.ps1

$certsDir = ".\certs"

# Create certs directory if it doesn't exist
if (!(Test-Path $certsDir)) {
    New-Item -ItemType Directory -Path $certsDir
    Write-Host "Created certs directory"
}

# Generate self-signed certificate using PowerShell
$cert = New-SelfSignedCertificate `
    -DnsName "localhost" `
    -CertStoreLocation "Cert:\CurrentUser\My" `
    -NotAfter (Get-Date).AddYears(1) `
    -KeyUsage DigitalSignature, KeyEncipherment `
    -Type SSLServerAuthentication

# Export certificate to PFX
$pfxPassword = ConvertTo-SecureString -String "localhost" -Force -AsPlainText
$pfxPath = "$certsDir\localhost.pfx"
Export-PfxCertificate -Cert $cert -FilePath $pfxPath -Password $pfxPassword

# Export certificate to PEM format using certutil
$certPath = "$certsDir\localhost.crt"
Export-Certificate -Cert $cert -FilePath "$certsDir\localhost.cer" -Type CERT

Write-Host ""
Write-Host "Certificates generated successfully!" -ForegroundColor Green
Write-Host "PFX file: $pfxPath"
Write-Host ""
Write-Host "To trust the certificate, run:" -ForegroundColor Yellow
Write-Host "Import-Certificate -FilePath '$certsDir\localhost.cer' -CertStoreLocation 'Cert:\LocalMachine\Root'"
Write-Host ""
Write-Host "Now you can run: npm run dev:https" -ForegroundColor Cyan
