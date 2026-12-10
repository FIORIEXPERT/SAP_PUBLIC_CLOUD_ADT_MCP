---
name: sap-public-cloud-odata
description: OData V2/V4 service development and consumption on SAP Public Cloud
---

# OData Services on SAP Public Cloud

## Service Types

| Version | Protocol | Use Case | Fiori Support |
|---------|----------|----------|---------------|
| **V4** | OData 4.0 | New development | Full (Fiori Elements) |
| **V2** | OData 2.0 | Legacy compatibility | Limited |

---

## Service Definition (SRVD)

### Create Service Definition

```abap
@EndUserText.label: 'Sales Order Service'
define service Z_SALES_ORDER_SERVICE {
  expose Z_I_SALESORDER as SalesOrder;
  expose Z_I_SALESORDERITEM as SalesOrderItem;
  expose Z_I_SALESORDERTYPE as SalesOrderType;
}
```

### Deploy via MCP

```javascript
// 1. Create service definition
await create_object({
  objectType: "SRVD",
  name: "Z_SALES_ORDER_SERVICE",
  description: "Sales Order OData Service",
  packageName: "ZMY_PACKAGE",
  transportRequest: "TR123456"
});

// 2. Add source
await update_source({
  objectType: "SRVD",
  name: "Z_SALES_ORDER_SERVICE",
  source: `@EndUserText.label: 'Sales Order Service'
define service Z_SALES_ORDER_SERVICE {
  expose Z_I_SALESORDER as SalesOrder;
  expose Z_I_SALESORDERITEM as SalesOrderItem;
}`,
  transportRequest: "TR123456"
});
```

---

## Service Binding (SRVB)

### V4 Binding (Fiori Elements) - Recommended

```javascript
// Create V4 UI binding
await create_object({
  objectType: "SRVB",  // Note: use create_service_binding tool when available
  // Or use update_service_binding tool
});
```

**Manual XML:**
```xml
<serviceBinding>
  <name>Z_SALES_ORDER_V4</name>
  <description>Sales Order V4 Service</description>
  <serviceDefinition>Z_SALES_ORDER_SERVICE</serviceDefinition>
  <bindingVariant>ODATA_V4_UI</bindingVariant>
  <serviceName>Z_SALES_ORDER</serviceName>
  <serviceVersion>0001</serviceVersion>
</serviceBinding>
```

### Binding Variants

| Variant | OData Version | Purpose |
|---------|---------------|---------|
| `ODATA_V4_UI` | V4 | Fiori Elements apps |
| `ODATA_V4_WEB_API` | V4 | Headless API consumption |
| `ODATA_V2_UI` | V2 | Legacy Fiori apps |
| `ODATA_V2_WEB_API` | V2 | Legacy API integration |

---

## Publishing Services

### Service Binding Publish

```javascript
// Publish service (make available)
await update_service_binding({
  service_binding_name: "Z_SALES_ORDER_V4",
  desired_publication_state: "published",
  service_name: "Z_SALES_ORDER",
  binding_variant: "ODATA_V4_UI"
});

// Unpublish
await update_service_binding({
  service_binding_name: "Z_SALES_ORDER_V4",
  desired_publication_state: "unpublished",
  service_name: "Z_SALES_ORDER"
});
```

### Service URL Patterns

**V4 Service:**
```
https://tenant.s4hana.cloud.sap/sap/opu/odata4/sap/z_sales_order_service/srvd_a2x/sap/salesorder/0001/SalesOrder
```

**V2 Service:**
```
https://tenant.s4hana.cloud.sap/sap/opu/odata/sap/Z_SALES_ORDER_SERVICE/SalesOrder
```

**$metadata:**
```
https://tenant.s4hana.cloud.sap/sap/opu/odata4/sap/z_sales_order_service/srvd_a2x/sap/salesorder/0001/$metadata
```

---

## Consuming OData Services

### V4 Service (Modern)

```javascript
// Using fetch with ADT cookies
const response = await fetch(
  'https://tenant.s4hana.cloud.sap/sap/opu/odata4/sap/z_sales_order_service/srvd_a2x/sap/salesorder/0001/SalesOrder?$top=10&$format=json',
  {
    headers: {
      'Accept': 'application/json',
      'Cookie': adtCookies  // MYSAPSSO2 from login
    }
  }
);
const data = await response.json();
```

### Query Options

| Option | Example | Description |
|--------|---------|-------------|
| `$top` | `$top=10` | Limit results |
| `$skip` | `$skip=20` | Pagination |
| `$filter` | `$filter=SalesOrderType eq 'TA'` | Filter |
| `$orderby` | `$orderby=CreationDate desc` | Sort |
| `$select` | `$select=SalesOrder,TotalNetAmount` | Projection |
| `$expand` | `$expand=_Item` | Navigation |
| `$count` | `$count=true` | Total count |
| `$format` | `$format=json` | Response format |

### Navigation (V4)

```javascript
// Expand to items
const url = '.../SalesOrder?$expand=_Item($select=SalesOrderItem,Material)';

// Navigate to related
const url = '.../SalesOrder(\'10000001\')/_Item';
```

---

## Fiori Elements Integration

### Required Annotations

```abap
@UI: {
  headerInfo: {
    typeName: 'Sales Order',
    typeNamePlural: 'Sales Orders',
    title: { value: 'SalesOrder' },
    description: { value: 'SoldToParty' }
  },
  lineItem: [
    { value: 'SalesOrder', label: 'Order' },
    { value: 'SalesOrderType', label: 'Type' },
    { value: 'SoldToParty', label: 'Customer' },
    { value: 'CreationDate', label: 'Created' },
    { value: 'TotalNetAmount', label: 'Amount' }
  ],
  selectionFields: [ 'SalesOrder', 'SalesOrderType', 'SoldToParty' ]
}
```

### Launchpad Integration

1. **Service Binding** → Publish as V4 UI
2. **Launchpad Designer** → Create App
3. **Semantic Object** → `SalesOrder`
4. **Action** → `display`
5. **Parameters** → Map to OData entity

---

## Standard SAP OData APIs

### Available APIs (SAP Delivered)

| API Name | Description | Protocol |
|----------|-------------|----------|
| `API_SALES_ORDER_SRV` | Sales Order CRUD | V2 |
| `API_PURCHASEORDER_PROCESS_SRV` | Purchase Order | V2 |
| `API_BUSINESS_PARTNER` | Business Partner | V2/V4 |
| `API_MATERIAL_DOCUMENT_SRV` | Material Documents | V2 |
| `API_PRODUCT_SRV` | Product Master | V2/V4 |
| `API_CUSTOMER_CREDIT_MANAGEMENT_SRV` | Credit Management | V2 |

### Consuming Standard APIs

```javascript
// Example: Read sales orders
const url = 'https://tenant.s4hana.cloud.sap/sap/opu/odata/sap/API_SALES_ORDER_SRV/A_SalesOrder?$top=10&$format=json';

const response = await fetch(url, {
  headers: {
    'Accept': 'application/json',
    'Cookie': adtCookies
  }
});
```

---

## Service Testing

### Postman Collection

```json
{
  "info": { "name": "SAP Public Cloud OData" },
  "auth": { "type": "noauth" },
  "variable": [
    { "key": "baseUrl", "value": "https://tenant.s4hana.cloud.sap" },
    { "key": "service", "value": "/sap/opu/odata4/sap/z_service/srvd_a2x/sap/entity/0001" }
  ],
  "item": [
    {
      "name": "Get Entities",
      "request": {
        "method": "GET",
        "url": "{{baseUrl}}{{service}}/EntitySet?$top=10&$format=json",
        "header": [
          { "key": "Accept", "value": "application/json" },
          { "key": "Cookie", "value": "{{MYSAPSSO2}}" }
        ]
      }
    }
  ]
}
```

### Health Check

```bash
# Service metadata
curl -H "Cookie: MYSAPSSO2=..." \
  "https://tenant.s4hana.cloud.sap/sap/opu/odata4/sap/z_service/srvd_a2x/sap/entity/0001/\$metadata"

# Service document
curl -H "Cookie: MYSAPSSO2=..." \
  "https://tenant.s4hana.cloud.sap/sap/opu/odata4/sap/z_service/srvd_a2x/sap/entity/0001/"
```

---

## Troubleshooting

### "403 Forbidden - UCON"
- Check UCON configuration in BTP Cockpit
- Ensure service binding is published
- Verify user has launchpad role

### "404 Not Found"
- Check service binding name matches
- Verify service is published
- Check URL path format

### "CSRF Token Required"
```javascript
// For mutating requests
const csrf = await fetch('/sap/bc/adt/discovery', {
  headers: { 'X-CSRF-Token': 'Fetch', 'Cookie': cookies }
}).then(r => r.headers.get('x-csrf-token'));

// Use in subsequent requests
headers['X-CSRF-Token'] = csrf;
```

### "Service Not Available"
- Check service binding status
- Verify transport imported to system
- Check BTP entitlements

---

## Best Practices

1. **Use V4 for new services** - Full Fiori Elements support
2. **Minimal exposure** - Only expose needed entities
3. **Version services** - Use semantic versioning (0001, 0002)
4. **Test in quality** - Import transport before production
5. **Monitor performance** - Use OData analytics in BTP
6. **Document APIs** - Add descriptions to entities/properties