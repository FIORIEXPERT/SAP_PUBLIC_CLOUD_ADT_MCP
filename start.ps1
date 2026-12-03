<#
.SYNOPSIS
Start MCP SAP Public Cloud Server

.DESCRIPTION
Builds and starts the MCP server for SAP Public Cloud ABAP development.
#>

param(
    [switch]$Dev = $false,
    [switch]$FirstLogin = $false
)

$projectDir = "C:\Users\lenovo\Projects\mcp-sap-public-cloud"
Set-Location $projectDir

Write-Host "MCP SAP Public Cloud Server" -ForegroundColor Cyan
Write-Host "=============================" -ForegroundColor Cyan

# Check .env exists
if (-not (Test-Path ".env")) {
    Write-Warning "No .env file found. Copying from .env.example..."
    Copy-Item ".env.example" ".env"
    Write-Host "Please edit .env with your SAP Public Cloud details:" -ForegroundColor Yellow
    Write-Host "  SAP_URL=https://your-tenant.s4hana.cloud.sap"
    Write-Host "  SAP_CLIENT=100"
    Write-Host "  SAP_AUTH_TYPE=sso"
    exit 1
}

# Install dependencies if needed
if (-not (Test-Path "node_modules")) {
    Write-Host "Installing dependencies..." -ForegroundColor Yellow
    npm install
}

# Install Playwright if needed
if (-not (Test-Path "node_modules/playwright")) {
    Write-Host "Installing Playwright..." -ForegroundColor Yellow
    npx playwright install chromium
}

# Build if not dev mode
if (-not $Dev) {
    Write-Host "Building TypeScript..." -ForegroundColor Yellow
    npm run build
}

# Set headless mode
if ($FirstLogin) {
    $env:SAP_BROWSER_HEADLESS = "false"
    Write-Host "First login mode: Visible browser for IdP authentication" -ForegroundColor Green
} else {
    $env:SAP_BROWSER_HEADLESS = "true"
    Write-Host "Headless mode: Using saved browser profile" -ForegroundColor Green
}

# Start server
Write-Host "Starting MCP server..." -ForegroundColor Green
if ($Dev) {
    npx tsx src/index.ts
} else {
    node dist/index.js
}