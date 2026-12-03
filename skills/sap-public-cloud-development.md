---
name: sap-public-cloud-development
description: SAP Public Cloud ABAP development workflow with RAP, CDS, and OData
---

# SAP Public Cloud Development Skill

This skill provides guidance for ABAP development on SAP Public Cloud using the RESTful Application Programming Model (RAP).

## Prerequisites

- SAP Public Cloud tenant with ABAP Environment
- MCP server configured with SSO authentication
- Transport request for all write operations
- Customer package (Z*, Y*, or /NAMESPACE/) - no $TMP available

## Development Workflow

### 1. Environment Setup
```bash
# Configure environment
export SAP_URL=https://your-tenant.s4hana.cloud.sap
export SAP_CLIENT=100
export SAP_AUTH_TYPE=sso
export SAP_BROWSER_PROFILE_DIR=~/.adt_browser_profile
export SAP_BROWSER_HEADLESS=true
```

### 2. Authentication
```
# First login (visible browser for IdP)
login_browser(headless=false)

# Subsequent logins (headless, ~4 seconds)
login_browser(headless=true)
check_connection()
```

### 3. Search & Discovery
```
# Find standard CDS views
search_objects(query="I_SalesOrder*", objectType="DDLS")

# Find customer objects in package
search_objects(query="Z*", objectType="CLAS", maxResults=100)

# List package contents
list_package(packageName="ZMY_PACKAGE")
```

## CDS View Development

### Create CDS View
```abap
@EndUserText.label: 'My Custom View'
@VDM.viewType: #BASIC
@AccessControl.authorizationCheck: #CHECK
define view entity Z_MY_VIEW as select from I_SalesOrder {
  key SalesOrder,
  SalesOrderType,
  SoldToParty,
  CreationDate,
  TotalNetAmount,
  TransactionCurrency
}
```

### Deploy CDS View
```
create_object(
  objectType="DDLS",
  name="Z_MY_VIEW",
  description="My Custom Sales Order View",
  packageName="ZMY_PACKAGE",
  transportRequest="TR123456"
)

# Add source code
update_source(
  objectType="DDLS",
  name="Z_MY_VIEW",
  source="...", // CDS source from above
  transportRequest="TR123456"
)

activate_objects(objects=[{type: "DDLS", name: "Z_MY_VIEW"}])
```

### Syntax Check
```
syntax_check(objectType="DDLS", name="Z_MY_VIEW")
```

## RAP Business Object Development

### 1. Behavior Definition
```abap
managed implementation in class ZBP_I_MY_OBJECT unique;
define behavior for Z_I_MY_OBJECT alias MyObject
persistent table ZMY_OBJECT
lock master
authorization master ( global )
etag master LastChangeDateTime
{
  create;
  update;
  delete;
  action Validate;
  action Cancel;
  field ( readonly ) key ID;
  field ( mandatory ) Name;
}
```

### 2. Behavior Implementation
```abap
CLASS ZBP_I_MY_OBJECT DEFINITION PUBLIC ABSTRACT FINAL FOR BEHAVIOR OF Z_I_MY_OBJECT.
  PROTECTED SECTION.
    METHODS:
      create FOR CREATE
        IMPORTING entities FOR CREATE RESULT mapped,
      update FOR UPDATE
        IMPORTING entities FOR UPDATE RESULT mapped,
      delete FOR DELETE
        IMPORTING keys FOR DELETE RESULT mapped,
      validate FOR ACTION
        IMPORTING keys FOR ACTION VALIDATE RESULT mapped.
ENDCLASS.
```

## OData Service Exposure

### Service Definition
```abap
@EndUserText.label: 'My Custom Service'
define service Z_MY_SERVICE {
  expose Z_I_MY_OBJECT as MyObject;
}
```

### Service Binding (V4 for Fiori Elements)
```
create_object(
  objectType="SRVD",
  name="Z_MY_SERVICE",
  description="My Custom OData Service",
  packageName="ZMY_PACKAGE",
  transportRequest="TR123456"
)

# Publish via service binding in Fiori Launchpad
```

## Transport Management

All write operations require a transport request on Public Cloud:

```
# Create transport request (via ADT or abapGit)
# Use transport request in all write operations:
create_object(..., transportRequest="TR123456")
update_source(..., transportRequest="TR123456")
activate_objects(..., transportRequest="TR123456")
delete_object(..., transportRequest="TR123456")
```

## Common Patterns

### Search Standard VDM Views
```
search_objects(query="I_*", objectType="DDLS", maxResults=200)
```

### Find Where Used
```
get_where_used(objectName="I_SALESORDER", objectType="DDLS")
```

### Get Type Information
```
get_type_info(typeName="ZMY_DOMAIN")
```

### Get CDS Metadata
```
get_cds_metadata(name="Z_I_MY_CDS_VIEW")
```

## Best Practices

1. **Always use customer namespace** (Z*, Y*, /CUST/)
2. **Never use $TMP** - not available on Public Cloud
3. **Use transport requests** for all changes
4. **Run syntax check** before activation
5. **Use managed RAP** for standard BO behavior
6. **Expose via V4 service bindings** for Fiori Elements
7. **Test in quality system** before production

## Troubleshooting

### Authentication Issues
- Clear browser profile: `rm -rf ~/.adt_browser_profile`
- Re-run `login_browser(headless=false)`
- Check IdP configuration in BTP cockpit

### Transport Issues
- Ensure transport request is open and assigned to you
- Check package is assigned to correct software component
- Verify transport layer configuration

### Activation Errors
- Run `syntax_check` first
- Check for missing dependencies
- Verify all referenced objects are active