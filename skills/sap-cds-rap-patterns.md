---
name: sap-cds-rap-patterns
description: Common CDS and RAP patterns for SAP Public Cloud
---

# CDS & RAP Patterns for SAP Public Cloud

## CDS View Patterns

### 1. Basic View Entity (Projection)
```abap
@EndUserText.label: 'Sales Order Projection'
@VDM.viewType: #PROJECTION
@AccessControl.authorizationCheck: #CHECK
define view entity Z_I_SALESORDERPROJ as select from I_SalesOrder {
  key SalesOrder,
  SalesOrderType,
  SoldToParty,
  CreationDate,
  TotalNetAmount,
  TransactionCurrency,
  _Item
}
```

### 2. Analytical Query
```abap
@EndUserText.label: 'Sales by Month'
@Analytics.query: true
@VDM.viewType: #CONSUMPTION
define view entity Z_C_SALESBYMONTH as select from I_SalesOrder {
  key SalesOrderType,
  key FiscalYear,
  key FiscalPeriod,
  @Semantics.amount.currencyCode: 'TransactionCurrency'
  sum(TotalNetAmount) as TotalAmount
} group by SalesOrderType, FiscalYear, FiscalPeriod
```

### 3. Interface View (for OData)
```abap
@EndUserText.label: 'Sales Order Interface'
@VDM.viewType: #BASIC
@AccessControl.authorizationCheck: #CHECK
@ObjectModel: {
  createEnabled: true,
  updateEnabled: true,
  deleteEnabled: true,
  compositionRoot: true
}
define view entity Z_I_SALESORDER_INT as select from I_SalesOrder {
  key SalesOrder,
  @ObjectModel.readOnly: true
  SalesOrderType,
  SoldToParty,
  CreationDate,
  TotalNetAmount,
  TransactionCurrency,
  /* associations */
  to_Item,
  to_Partner
}
```

### 4. Consumption View (Value Help)
```abap
@EndUserText.label: 'Sales Order Type Value Help'
@VDM.viewType: #CONSUMPTION
define view entity Z_C_SALESORDERTYPE_VH as select from I_SalesOrderType {
  key SalesOrderType,
  @Consumption.valueHelpDefinition: [{ entity: { element: 'SalesOrderType' } }]
  SalesOrderTypeName
} where SalesOrderType <> ''
```

## RAP Patterns

### 1. Managed BO (Standard)
```abap
managed implementation in class ZBP_I_MY_BO unique;
define behavior for Z_I_MY_BO alias MyBO
persistent table ZMY_BO
lock master
authorization master ( global )
etag master LastChangeDateTime
{
  create;
  update;
  delete;
  field ( readonly ) key ID;
  field ( mandatory ) Name;
  field ( readonly ) CreatedAt;
  field ( readonly ) CreatedBy;
}
```

### 2. Unmanaged BO (Custom Logic)
```abap
unmanaged implementation in class ZBP_I_MY_BO unique;
define behavior for Z_I_MY_BO alias MyBO
persistent table ZMY_BO
lock master
authorization master ( global )
{
  create;
  update;
  delete;
  action Validate;
  action Cancel;
  field ( readonly ) key ID;
}
```

### 3. Projection BO (Reuse Standard)
```abap
projection;
define behavior for Z_I_SALESORDER_INT alias SalesOrder
{
  use create;
  use update;
  use delete;
  action Validate;
  field ( readonly ) key SalesOrder;
}
```

### 4. Draft-Enabled BO
```abap
managed implementation in class ZBP_I_DRAFT_BO unique;
define behavior for Z_I_DRAFT_BO alias DraftBO
draft table ZMY_DRAFT_BO
lock master
authorization master ( global )
etag master LastChangeDateTime
{
  create;
  update;
  delete;
  draft action Edit;
  draft action Activate;
  draft action Discard;
  draft action Resume;
  field ( readonly ) key ID;
  field ( mandatory ) Name;
}
```

## Behavior Implementation Patterns

### 1. Create with Numbering
```abap
METHOD create FOR CREATE.
  LOOP AT entities INTO DATA(entity).
    " Generate ID if not provided
    IF entity-%cid IS INITIAL.
      entity-id = generate_id( ).
    ENDIF.
    " Set defaults
    entity-createdat = utclong_current( ).
    entity-createdby = sy-uname.
    INSERT zmy_bo FROM @entity.
    mapped-%cid = entity-%cid.
    mapped-id = entity-id.
  ENDLOOP.
ENDMETHOD.
```

### 2. Update with Validation
```abap
METHOD update FOR UPDATE.
  LOOP AT entities INTO DATA(entity).
    " Validate
    IF entity-name IS INITIAL.
      FAILED-entity = entity.
      FAILED-entity-%msg = NEW #( type = 'E' text = 'Name is required' ).
      CONTINUE.
    ENDIF.
    " Update
    entity-changedat = utclong_current( ).
    entity-changedby = sy-uname.
    UPDATE zmy_bo FROM @entity.
    mapped-%cid = entity-%cid.
  ENDLOOP.
ENDMETHOD.
```

### 3. Custom Action
```abap
METHOD validate FOR ACTION.
  LOOP AT keys INTO DATA(key).
    SELECT SINGLE * FROM zmy_bo WHERE id = key-id.
    IF sy-subrc = 0.
      " Validation logic
      IF some_condition.
        result-%cid = key-%cid.
        result-status = 'VALID'.
      ELSE.
        FAILED-key = key.
        FAILED-key-%msg = NEW #( type = 'E' text = 'Validation failed' ).
      ENDIF.
    ENDIF.
  ENDLOOP.
ENDMETHOD.
```

### 4. Determinations (Auto-fill)
```abap
METHOD determine_createdby FOR DETERMINE ON CREATE.
  LOOP AT entities INTO DATA(entity).
    entity-createdby = sy-uname.
    entity-createdat = utclong_current( ).
  ENDLOOP.
ENDMETHOD.
```

### 5. Validations
```abap
METHOD validate_name FOR VALIDATE ON CREATE UPDATE.
  LOOP AT entities INTO DATA(entity).
    IF strlen( entity-name ) > 100.
      FAILED-entity = entity.
      FAILED-entity-%msg = NEW #( type = 'E' text = 'Name too long' ).
    ENDIF.
  ENDLOOP.
ENDMETHOD.
```

## Association Patterns

### 1. Composition (Parent-Child)
```abap
define view entity Z_I_PARENT as select from ZPARENT {
  key ParentID,
  Name,
  /* composition */
  @ObjectModel.association.type: [#TO_COMPOSITION_CHILD]
  _Child as composition of Z_I_CHILD
}

define view entity Z_I_CHILD as select from ZCHILD {
  key ParentID,
  key ChildID,
  Name,
  @ObjectModel.association.type: [#TO_COMPOSITION_PARENT, #TO_COMPOSITION_ROOT]
  _Parent as association to Z_I_PARENT
}
```

### 2. To-One Association
```abap
define view entity Z_I_ORDER as select from ZORDER {
  key OrderID,
  CustomerID,
  @ObjectModel.association.type: [#TO_ONE]
  _Customer as association to I_Customer on $projection.CustomerID = _Customer.Customer
}
```

### 3. To-Many Association
```abap
define view entity Z_I_CUSTOMER as select from ZCUSTOMER {
  key CustomerID,
  Name,
  @ObjectModel.association.type: [#TO_MANY]
  _Orders as association to Z_I_ORDER on $projection.CustomerID = _Orders.CustomerID
}
```

## OData Annotations

### 1. UI Annotations (Fiori Elements)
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

### 2. Value Help Annotations
```abap
@Consumption.valueHelpDefinition: [
  { entity: { name: 'Z_C_SALESORDERTYPE_VH', element: 'SalesOrderType' } }
]
SalesOrderType
```

### 3. Filter Annotations
```abap
@ObjectModel.filter.editable: true
@ObjectModel.mandatoryFilter: true
@Consumption.filter: { selectionType: #SINGLE, multipleSelections: false }
SalesOrderType
```

## Common CDS Functions

### String Functions
```abap
concat( field1, field2 )
substring( field, 1, 10 )
upper( field )
lower( field )
trim( field )
lpad( field, 10, '0' )
```

### Date Functions
```abap
utclong_current()           -- Current UTC timestamp
session_context( 'DATUM' )  -- User date
days_between( date1, date2 )
months_between( date1, date2 )
```

### Numeric Functions
```abap
round( amount, 2 )
floor( amount )
ceil( amount )
abs( amount )
```

### Case Expressions
```abap
case
  when status = 'A' then 'Active'
  when status = 'I' then 'Inactive'
  else 'Unknown'
end
```

## Best Practices

1. **Always use @AccessControl** - required for OData exposure
2. **Use VDM annotations** - for SAP standard integration
3. **Define associations explicitly** - for navigation
4. **Use managed RAP** - unless custom logic requires unmanaged
5. **Enable draft** - for better UX in Fiori
6. **Add UI annotations** - for automatic Fiori Elements UI
7. **Test syntax before activation** - prevents transport issues