---
name: sap-public-cloud-authentication
description: SSO and authentication patterns for SAP Public Cloud ADT
---

# SAP Public Cloud Authentication Guide

## Authentication Methods

| Method | Description | Use Case |
|--------|-------------|----------|
| **SSO (SAML/OIDC)** | Browser-based Playwright automation | **Recommended** for Public Cloud |
| **Basic Auth** | Username/password | On-premise only |
| **OAuth** | Client credentials | Technical users |

---

## SSO Authentication (Recommended)

### How It Works

```
┌─────────────┐     ┌──────────────┐     ┌─────────────┐     ┌──────────────┐
│  MCP Client │────▶│  Playwright  │────▶│  IdP (SAML) │────▶│  SAP Public  │
│             │     │  Browser     │     │  Login      │     │  Cloud ADT   │
└─────────────┘     └──────────────┘     └─────────────┘     └──────────────┘
                           │                    │                    │
                           ▼                    ▼                    ▼
                    Persistent Profile    MYSAPSSO2 Cookie    Reentrance Ticket
                    (~/.adt_browser_      (Secure, HttpOnly)   (Short-lived)
                     profile)             Auto-renewed         Per session
```

### Configuration

```env
# .env
SAP_AUTH_TYPE=sso
SAP_BROWSER_PROFILE_DIR=~/.adt_browser_profile
SAP_BROWSER_HEADLESS=true          # false for first login
```

### First Login (Interactive)

```bash
# Run with visible browser
SAP_BROWSER_HEADLESS=false npm start

# Or via tool
login_browser(headless=false)
```

**Flow:**
1. Playwright launches Chrome with persistent profile
2. Opens: `https://tenant.s4hana.cloud.sap/sap/bc/adt/core/http/reentranceticket`
3. Redirects to corporate IdP (Okta, Azure AD, SAP Cloud Identity)
4. User logs in with corporate credentials
2FA/MFA if configured
5. Session cookies saved to `~/.adt_browser_profile`
6. Reentrance ticket obtained for API access

### Subsequent Logins (Headless ~4 seconds)

```bash
# Run headless
SAP_BROWSER_HEADLESS=true npm start

# Or via tool
login_browser(headless=true)
```

**Flow:**
1. Playwright loads saved profile (cookies, localStorage)
2. Navigates to reentrance ticket URL
3. IdP recognizes existing session (SSO)
4. No user interaction needed
5. New ticket obtained in ~4 seconds

---

## Browser Profile Management

### Profile Location
```bash
# Default
~/.adt_browser_profile

# Custom (Windows)
C:/Users/<user>/.adt_browser_profile

# Custom via env
SAP_BROWSER_PROFILE_DIR=/path/to/profile
```

### Clearing Profile (Reset Authentication)

```bash
# Linux/Mac
rm -rf ~/.adt_browser_profile

# Windows PowerShell
Remove-Item -Recurse -Force ~/.adt_browser_profile
```

### Profile Contents
- `Cookies` - MYSAPSSO2, SAP_SESSIONID, XSRF cookies
- `LocalStorage` - IdP tokens, preferences
- `SessionStorage` - Temporary session data
- `Preferences` - Browser settings

---

## Reentrance Ticket Flow

### What Is It?
A short-lived token (valid for session) that replaces SAML assertion for API calls.

### How It Works
```
1. Browser gets SAML assertion from IdP
2. POST to /sap/bc/adt/core/http/reentranceticket
3. SAP validates SAML, issues reentrance ticket
4. Ticket sent via redirect to local callback server
5. Ticket used as cookie for subsequent ADT calls
```

### Ticket Format
```
MYSAPSSO2=<base64_encoded_ticket>; domain=tenant.s4hana.cloud.sap; path=/; secure; SameSite=None
```

### Validity
- **Session-based** - expires with browser session
- **Renewed automatically** on each `login_browser()` call
- **Single-use per login** - new ticket each authentication

---

## Troubleshooting

### "Authentication Failed"
```bash
# 1. Clear profile
rm -rf ~/.adt_browser_profile

# 2. First login with visible browser
SAP_BROWSER_HEADLESS=false login_browser(headless=false)

# 3. Check IdP allows tenant
# BTP Cockpit → Security → Trust Configuration
```

### "Cookie Expired / 401 Unauthorized"
```bash
# Re-authenticate (automatic on next call)
login_browser(headless=true)
```

### "MFA/2FA Issues"
- Ensure browser profile persists MFA session
- Some IdPs require MFA per session
- Check IdP "remember device" settings

### "Headless Login Fails"
```bash
# Debug with visible browser
SAP_BROWSER_HEADLESS=false node -e "
const { AdtClient } = require('./dist/adt/client.js');
const { getConfig } = require('./dist/config/index.js');
const client = new AdtClient(getConfig());
await client.loginBrowser(false);
"
```

### Profile Corruption
```bash
# Delete and recreate
rm -rf ~/.adt_browser_profile
login_browser(headless=false)
```

---

## Network Requirements

### Required Access
| Endpoint | Port | Purpose |
|----------|------|---------|
| `tenant.s4hana.cloud.sap` | 443 | ADT API, IdP |
| `accounts.sap.com` | 443 | SAP Cloud Identity |
| Corporate IdP | 443 | SAML/OIDC |

### Proxy Configuration
```bash
# If behind corporate proxy
export HTTPS_PROXY=http://proxy.company.com:8080
export HTTP_PROXY=http://proxy.company.com:8080
export NO_PROXY=localhost,127.0.0.1,.company.com
```

---

## Security Best Practices

1. **Profile Permissions**
   ```bash
   chmod 700 ~/.adt_browser_profile
   ```

2. **Don't Commit Profile**
   - Add to `.gitignore`
   - Never share profile directory

3. **Rotate Regularly**
   - Profile auto-renews on login
   - Manual clear monthly recommended

4. **Headless in CI/CD**
   ```yaml
   # GitHub Actions example
   - name: Login to SAP
     run: |
       login_browser(headless=true)
       # Use in subsequent steps
   ```

---

## API Usage

### Check Connection
```javascript
const conn = await check_connection();
// { connected: true, authType: "sso", writeEnabled: false }
```

### Get Login State
```javascript
// Returns { state: "done|pending|failed", message: "..." }
const state = adtClient.getLoginState();
```

### Manual Re-authentication
```javascript
// Force new login
await login_browser({ headless: true });
```