# MCP Server for SAP Public Cloud

A Model Context Protocol (MCP) server providing tools for ABAP development on SAP Public Cloud with SSO authentication.
<img width="1107" height="833" alt="image" src="https://github.com/user-attachments/assets/157b8030-85da-41b0-aa76-c178ac9fef53" />
<img width="1105" height="808" alt="image" src="https://github.com/user-attachments/assets/0d4dc423-a477-411b-8c55-dcfcf41dec20" />

## Features

- **SSO Authentication** via Playwright browser automation (replicates Eclipse ADT)
- **Repository Operations** - Search, read, create, update, delete ABAP objects
- **CDS & RAP Support** - CDS views, Behavior Definitions, Service Definitions
- **OData Services** - Service definitions and bindings
- **Transport Management** - All write operations require transport requests
- **Syntax Checking** - ABAP syntax validation
- **Where-Used Analysis** - Find object dependencies

## Quick Start

### 1. Install Dependencies
```bash
cd mcp-sap-public-cloud
npm install
npx playwright install chromium
```

### 2. Configure Environment
```bash
cp .env.example .env
# Edit .env with your SAP Public Cloud details
```

Required configuration:
```env
SAP_URL=https://your-tenant.s4hana.cloud.sap
SAP_CLIENT=100
SAP_AUTH_TYPE=sso
SAP_BROWSER_PROFILE_DIR=~/.adt_browser_profile
SAP_BROWSER_HEADLESS=true
```

### 3. Build & Run
```bash
npm run build
npm start
```

### 4. First Login (Visible Browser)
```bash
# The server will prompt for browser login on first connection
# Log in via your IdP in the opened browser window
```

### 5. Subsequent Runs (Headless)
```bash
# Uses saved session, completes in ~4 seconds
# Set SAP_BROWSER_HEADLESS=true
```

## Available Tools

### Authentication
| Tool | Description |
|------|-------------|
| `login_browser` | SSO login via Playwright browser |
| `check_connection` | Verify ADT connectivity |

### Repository Search
| Tool | Description |
|------|-------------|
| `search_objects` | Search objects by pattern (supports wildcards) |
| `list_package` | List all objects in a package |

### Object Operations
| Tool | Description |
|------|-------------|
| `get_source` | Read object source code (active) |
| `syntax_check` | Run ABAP syntax check |
| `create_object` | Create new CLAS/INTF/DDLS (requires transport) |
| `update_source` | Update object source (requires transport) |
| `activate_objects` | Activate objects (requires transport) |
| `delete_object` | Delete object (requires transport + confirmation) |

### CDS & RAP
| Tool | Description |
|------|-------------|
| `get_cds_metadata` | Get CDS view metadata |
| `get_behavior_definition` | Get RAP Behavior Definition |

### OData Services
| Tool | Description |
|------|-------------|
| `list_service_definitions` | List service definitions |
| `get_service_definition` | Get service definition source |

### Utilities
| Tool | Description |
|------|-------------|
| `get_type_info` | Get type information (domain, data element) |
| `get_where_used` | Find where object is used |

## Example Usage

### Search Standard VDM Views
```javascript
await search_objects({
  query: "I_SalesOrder*",
  objectType: "DDLS",
  maxResults: 50
});
```

### Create Custom CDS View
```javascript
await create_object({
  objectType: "DDLS",
  name: "Z_MY_VIEW",
  description: "My Custom View",
  packageName: "ZMY_PACKAGE",
  transportRequest: "TR123456"
});

await update_source({
  objectType: "DDLS",
  name: "Z_MY_VIEW",
  source: `@EndUserText.label: 'My View'
@VDM.viewType: #BASIC
define view entity Z_MY_VIEW as select from I_SalesOrder {
  key SalesOrder,
  SalesOrderType,
  TotalNetAmount
}`,
  transportRequest: "TR123456"
});

await activate_objects({
  objects: [{ type: "DDLS", name: "Z_MY_VIEW" }],
  transportRequest: "TR123456"
});
```

### Syntax Check
```javascript
await syntax_check({
  objectType: "DDLS",
  name: "Z_MY_VIEW"
});
```

## Skills

The `skills/` directory contains guidance for common tasks:

- `sap-public-cloud-development.md` - Complete development workflow
- `sap-cds-rap-patterns.md` - CDS & RAP code patterns
- `sap-transport-management.md` - Transport management guide

## Architecture

```
┌─────────────────┐     ┌──────────────────┐     ┌─────────────────┐
│   MCP Client    │────▶│   MCP Server     │────▶│  SAP Public     │
│  (Claude/IDE)   │     │  (TypeScript)    │     │  Cloud ADT      │
└─────────────────┘     └──────────────────┘     └─────────────────┘
                              │
                              ▼
                       ┌──────────────────┐
                       │  Playwright      │
                       │  Browser         │
                       │  (SSO Profile)   │
                       └──────────────────┘
```

## Authentication Flow

1. **First Run**: `login_browser(headless=false)` opens visible Chrome
2. **User logs in** via corporate IdP (SAML/OIDC)
3. **Session saved** to `~/.adt_browser_profile` (cookies, MYSAPSSO2)
4. **Subsequent runs**: `login_browser(headless=true)` uses saved session (~4s)

## Requirements

- Node.js 20+
- Playwright Chromium (auto-installed)
- SAP Public Cloud tenant with ABAP Environment
- Network access to tenant ADT endpoint

## Troubleshooting

### Authentication Fails
```bash
# Clear browser profile
rm -rf ~/.adt_browser_profile

# Re-run with visible browser
SAP_BROWSER_HEADLESS=false npm start
```

### Transport Errors
- Ensure transport request exists and is open
- Verify package assigned to transport layer
- Check object not locked in another transport

### Connection Timeout
- Increase timeout in client config
- Check network/firewall access to tenant
- Verify SAP_URL includes correct protocol (https://)

## License

MIT
