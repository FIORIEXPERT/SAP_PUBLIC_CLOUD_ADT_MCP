---
name: sap-public-cloud-debugging
description: Debugging and troubleshooting techniques for SAP Public Cloud ABAP
---

# Debugging on SAP Public Cloud

## Debugging Limitations

| Feature | On-Premise | Public Cloud |
|---------|------------|--------------|
| **External Debugging** | ✅ Full | ❌ Not available |
| **SQL Trace (ST05)** | ✅ | ❌ |
| **Runtime Analysis (SAT)** | ✅ | ❌ |
| **ABAP Debugger** | ✅ | ✅ (limited) |
| **Database Access** | ✅ | ❌ (no SE16/SE16N) |

---

## Available Debugging Tools

### 1. ABAP Debugger (via ADT)

```abap
" Set breakpoint in source
BREAK-POINT.

" Conditional breakpoint
IF sy-uname = 'DEVELOPER'.
  BREAK-POINT.
ENDIF.

" Breakpoint with log
BREAK-POINT ID zmy_log.

" Assertion (dumps if false)
ASSERT 1 = 2 ID zmy_assert.
```

### 2. Debugging via MCP

```javascript
// Note: Direct debugging not available via ADT REST API
// Use these alternatives instead:
```

---

## Alternative Debugging Strategies

### 1. Logging & Tracing

#### Application Log (BALLOG)

```abap
" Write to application log
CALL FUNCTION 'BAL_LOG_MSG_ADD'
  EXPORTING
    msgid     = 'ZMY_APP'
    msgty     = 'I'
    msgno     = '001'
    msgv1     = |Processing order: { order_id }|.
CALL FUNCTION 'BAL_DB_SAVE'
  EXPORTING
    log_handle = log_handle.
```

#### Custom Database Log Table

```abap
" Create ZMY_DEBUG_LOG table
@EndUserText.label: 'Debug Log'
@AbapCatalog.tableCategory: #TRANSPARENT
define table zmy_debug_log {
  key client     : abap.clnt not null;
  key log_id     : abap.uuid not null;
  timestamp      : abap.tstmpl not null;
  username       : abap.char(12);
  program        : abap.char(40);
  message        : abap.string(1000);
  severity       : abap.char(1) with default 'I';  " I=Info, W=Warning, E=Error
  context_data   : abap.string(5000);
}

" Insert log entry
INSERT zmy_debug_log FROM @(
  VALUE #(
    client     = sy-mandt
    log_id     = uuid( )
    timestamp  = utclong_current( )
    username   = sy-uname
    program    = sy-repid
    message    = |Order { order_id } failed: { error_msg }|
    severity   = 'E'
    context_data = context_json
  )
).
```

### 2. Runtime Dumps Analysis

```javascript
// Get runtime dumps via ADT
const dumps = await runtime_list_feeds({
  feed_type: "dumps",
  user: "DEVELOPER",
  max_results: 10,
  from: "20241201000000"
});

// Get specific dump details
const dump = await runtime_get_dump_by_id({
  dump_id: "DUMP_ID_FROM_LIST"
});
```

### 3. SQL Trace via ADT

```javascript
// Create profiler trace
const traceParams = await runtime_create_profiler_trace_parameters({
  description: "Trace sales order creation",
  sql_trace: true,
  all_db_events: true,
  max_time_for_tracing: 300
});

// Run with profiling
const result = await runtime_run_class({
  class_name: "ZCL_MY_HANDLER",
  profile: true,
  description: traceParams.description
});

// Analyze trace
const analysis = await runtime_analyze_profiler_trace({
  trace_id_or_uri: result.trace_id,
  view: "db_accesses",
  top: 20
});
```

---

## Common Issues & Solutions

### 1. Activation Errors

| Error | Cause | Solution |
|-------|-------|----------|
| `TABL/DS not active` | Referenced structure inactive | Activate dependencies first |
| `DDLS/DF syntax error` | CDS syntax invalid | Run `syntax_check` first |
| `Object in other transport` | Object locked | Check SE03, release other TR |
| `Package not in transport layer` | Wrong software component | Fix package attributes |

### 2. OData Service Issues

| Error | Cause | Solution |
|-------|-------|----------|
| `403 Forbidden - UCON` | Authorization check failed | Check service binding publish, user roles |
| `404 Not Found` | Wrong service URL | Verify service binding name + version |
| `CSRF token required` | Missing CSRF | Fetch token before mutating requests |
| `Entity not found` | Wrong entity set name | Check service definition expose |

### 3. Transport Issues

| Error | Cause | Solution |
|-------|-------|----------|
| `TR not importable` | Missing dependencies | Import prerequisites first |
| `Object locked in other TR` | Parallel development | Coordinate with team, release other TR |
| `Package not in transport layer` | Software component mismatch | Fix in BTP Cockpit → Transport Management |

### 4. RAP Runtime Errors

| Error | Cause | Solution |
|-------|-------|----------|
| `ETAG mismatch` | Concurrent update | Implement optimistic locking retry |
| `Authorization failed` | Missing role | Assign business role in Launchpad |
| `Action not allowed` | BO state invalid | Check state machine in behavior def |

---

## Diagnostic Tools via MCP

### Check Object Status

```javascript
// Syntax check
const syntax = await syntax_check({ objectType: "DDLS", name: "Z_MY_VIEW" });

// Where used
const usage = await get_where_used({ objectName: "I_SALESORDER", objectType: "DDLS" });

// Type info
const typeInfo = await get_type_info({ typeName: "ZMY_DOMAIN" });

// CDS metadata
const meta = await get_cds_metadata({ name: "Z_I_MY_CDS" });
```

### List Inactive Objects

```javascript
const inactive = await get_inactive_objects();
// Returns: classes, tables, CDS views awaiting activation
```

### Search Source Code

```javascript
// Find all uses of a pattern
const results = await search_source({
  query: "BREAK-POINT",
  packages: ["ZMY_PACKAGE"],
  object_types: ["CLAS", "PROG", "DDLS"]
});
```

---

## Performance Analysis

### 1. Profiler Trace

```javascript
// Create trace parameters
const params = await runtime_create_profiler_trace_parameters({
  description: "Analyze performance",
  all_procedural_units: true,
  all_internal_table_events: true,
  sql_trace: true,
  all_db_events: true,
  max_time_for_tracing: 600
});

// Run program with trace
await runtime_run_program({
  program_name: "ZMY_REPORT",
  profile: true,
  description: params.description
});

// Analyze
const hitlist = await runtime_analyze_profiler_trace({
  trace_id_or_uri: trace_id,
  view: "hitlist",
  top: 50
});
```

### 2. Database Access Analysis

```javascript
const dbAccess = await runtime_analyze_profiler_trace({
  trace_id_or_uri: trace_id,
  view: "db_accesses",
  top: 20
});
// Shows: SELECT statements, execution time, rows returned
```

### 3. Statement Analysis

```javascript
const statements = await runtime_analyze_profiler_trace({
  trace_id_or_uri: trace_id,
  view: "statements",
  top: 30
});
// Shows: ABAP statements, execution count, time per statement
```

---

## Monitoring & Alerting

### 1. Gateway Error Log

```javascript
const errors = await runtime_get_gateway_error_log({
  max_results: 50,
  from: "20241201000000",
  to: "20241231235959"
});
// Returns: OData errors with payload, stack trace, user
```

### 2. System Messages

```javascript
const messages = await runtime_list_system_messages({
  max_results: 20
});
// Returns: SM02 system messages
```

### 3. Runtime Dumps

```javascript
const dumps = await runtime_list_feeds({
  feed_type: "dumps",
  user: "*",
  max_results: 20
});
// Returns: Short dumps with error, program, position
```

---

## Best Practices for Debugging

### 1. Structured Logging

```abap
CLASS zcl_debug_logger DEFINITION PUBLIC FINAL CREATE PRIVATE.
  PUBLIC SECTION.
    CLASS-METHODS:
      log_info   IMPORTING iv_msg TYPE string iv_context TYPE string OPTIONAL,
      log_warn   IMPORTING iv_msg TYPE string iv_context TYPE string OPTIONAL,
      log_error  IMPORTING iv_msg TYPE string iv_context TYPE string OPTIONAL.
  PRIVATE SECTION.
    CLASS-DATA: mv_enabled TYPE abap_bool VALUE abap_true.
ENDCLASS.

CLASS zcl_debug_logger IMPLEMENTATION.
  METHOD log_info.
    " Write to ZMY_DEBUG_LOG table
    INSERT zmy_debug_log FROM @( ... ).
  ENDMETHOD.
ENDCLASS.

" Usage
zcl_debug_logger=>log_info( |Order { order_id } created| ).
zcl_debug_logger=>log_error( |Failed: { error }| ).
```

### 2. Correlation IDs

```abap
" Pass correlation ID through call chain
METHOD create_order.
  DATA(corr_id) = uuid( ).
  zcl_debug_logger=>log_info( |Starting order creation| corr_id ).
  
  validate_input( corr_id ).
  save_to_db( corr_id ).
  trigger_workflow( corr_id ).
ENDMETHOD.
```

### 3. Test-Driven Debugging

```abap
" Write unit test first to reproduce issue
CLASS zcl_my_handler_test DEFINITION FOR TESTING.
  PRIVATE SECTION.
    METHODS: test_create_order FOR TESTING.
ENDCLASS.

CLASS zcl_my_handler_test IMPLEMENTATION.
  METHOD test_create_order.
    " Given
    DATA(input) = VALUE #( ... ).
    
    " When
    DATA(result) = cut->create_order( input ).
    
    " Then
    cl_abap_unit_assert=>assert_equals( ... ).
  ENDMETHOD.
ENDCLASS.
```

---

## Quick Reference Commands

```bash
# Check connection
check_connection

# List all objects in package
list_package(packageName="ZMY_PACKAGE")

# Search for pattern
search_objects(query="BREAK-POINT", objectType="CLAS")

# Syntax check before activation
syntax_check(objectType="DDLS", name="Z_MY_VIEW")

# Get CDS metadata
get_cds_metadata(name="Z_I_MY_VIEW")

# Find where used
get_where_used(objectName="I_SALESORDER", objectType="DDLS")

# Get type info
get_type_info(typeName="ZMY_DOMAIN")

# Check runtime dumps
runtime_list_feeds(feed_type="dumps", max_results=10)

# Analyze performance
runtime_create_profiler_trace_parameters(description="Test")
runtime_run_class(class_name="ZCL_MY_CLASS", profile=true)
```