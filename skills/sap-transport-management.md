---
name: sap-transport-management
description: Transport management for SAP Public Cloud ABAP development
---

# Transport Management for SAP Public Cloud

## Overview

On SAP Public Cloud, **all write operations require a transport request**. There is no $TMP package.

## Transport Types

| Type | Description | Use Case |
|------|-------------|----------|
| **Workbench** | Cross-client, contains repository objects | ABAP development |
| **Customizing** | Client-specific, contains config data | Customizing changes |

## Creating Transport Requests

### Via ADT (Eclipse/ABAP Development Tools)
1. Open Transport Organizer (SE09/SE10)
2. Create → Workbench Request
3. Enter description
4. Assign to user

### Via abapGit (Recommended)
```yaml
# .abapgit.xml
{
  "package": "ZMY_PACKAGE",
  "transport": "TR123456"
}
```

### Via Transport Management Service (BTP)
- BTP Cockpit → Transport Management
- Create transport request
- Assign to developer

## Using Transports in MCP Tools

All write tools require `transportRequest` parameter:

```javascript
// Create object
await create_object({
  objectType: "CLAS",
  name: "ZCL_MY_CLASS",
  description: "My Class",
  packageName: "ZMY_PACKAGE",
  transportRequest: "TR123456"
});

// Update source
await update_source({
  objectType: "CLAS",
  name: "ZCL_MY_CLASS",
  source: "...",
  transportRequest: "TR123456"
});

// Activate
await activate_objects({
  objects: [{ type: "CLAS", name: "ZCL_MY_CLASS" }],
  transportRequest: "TR123456"
});

// Delete
await delete_object({
  objectType: "CLAS",
  name: "ZCL_MY_CLASS",
  transportRequest: "TR123456",
  confirm: true
});
```

## Transport Lifecycle

```
DEV System → Quality System → Production System
   (Create)      (Import)        (Import)
```

### Release Process
1. **Developer** creates/changes objects in transport
2. **Developer** releases transport request
3. **Transport Management** imports to Quality
4. **Testing** in Quality system
5. **Transport Management** imports to Production

## Best Practices

### 1. One Feature = One Transport
- Group related changes in single transport
- Easier to revert if issues

### 2. Name Convention
```
TR<YYYYMMDD><NNN>  e.g., TR20241203001
```

### 3. Package Assignment
- Each customer package → dedicated transport layer
- Standard packages (SAP*) → SAP transports only

### 4. Release Order
- Data Dictionary (DDLS, TABL) first
- CDS Views (DDLS)
- Classes/Interfaces (CLAS, INTF)
- RAP Objects (BDEF, BDEF_IMPL)
- Services (SRVD, SRVB)

## Common Issues

### "Package not in transport layer"
- Assign package to correct software component
- Check transport layer in package attributes

### "Object already in another transport"
- Check object locks (SE03)
- Release or delete conflicting transport

### "Transport not importable"
- Check import queue in target system
- Verify transport layer configuration
- Check for missing dependencies

## Transport Commands (ADT)

```bash
# List transports
list_transports

# Show transport contents
get_transport(transportNumber="TR123456")

# Release transport
release_transport(transportNumber="TR123456")

# Check transport status
get_transport_status(transportNumber="TR123456")
```

## Public Cloud Specifics

### No $TMP Package
- All objects must be in customer namespace (Z*, Y*, /NAMESPACE/)
- Every change requires transport

### Software Components
- Customer development: ZLOCAL or custom component
- Standard SAP: SAP_* components (read-only)

### Transport Layers
- Standard: Z_LOCAL
- Custom: Z_<CUSTOMER>

### Import Queue
- Managed by Transport Management Service
- Scheduled imports to Q/P systems
- Manual import for urgent fixes