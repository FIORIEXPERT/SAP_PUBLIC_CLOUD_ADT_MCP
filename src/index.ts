/**
 * MCP Server for SAP Public Cloud ADT
 * Provides tools for ABAP development on SAP Public Cloud
 */
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  McpError,
  ErrorCode,
} from '@modelcontextprotocol/sdk/types.js';
import { getConfig, SapConfig, OBJECT_TYPES } from './config/index.js';
import { AdtClient, AdtError } from './adt/client.js';

const config = getConfig();
const adtClient = new AdtClient(config);

const server = new Server(
  {
    name: 'mcp-sap-public-cloud',
    version: '1.0.0',
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

// Tool definitions
const tools = [
  // Authentication
  {
    name: 'login_browser',
    description: 'Start browser-based SSO login (Playwright). First run opens visible browser for IdP login; subsequent runs use saved profile (headless).',
    inputSchema: {
      type: 'object',
      properties: {
        headless: { type: 'boolean', description: 'Run browser headless (default: false for first login)', default: false },
        profileDir: { type: 'string', description: 'Custom browser profile directory' },
      },
    },
  },
  {
    name: 'check_connection',
    description: 'Verify ADT connectivity to SAP system.',
    inputSchema: { type: 'object', properties: {} },
  },

  // Repository search
  {
    name: 'search_objects',
    description: 'Search repository objects by name pattern. Supports wildcards (ZCL_*, I_*, etc.).',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search query (e.g., ZCL_*, I_SalesOrder*)' },
        objectType: { type: 'string', description: 'Object type: CLAS, INTF, DDLS, DCLS, BDEF, SRVD, TABL, STRU, DOMA, FUGR, FUNC, PROG, DEVC', enum: Object.keys(OBJECT_TYPES) },
        maxResults: { type: 'number', description: 'Maximum results (default: 50)', default: 50 },
      },
      required: ['query'],
    },
  },

  // Object operations
  {
    name: 'get_source',
    description: 'Read source code of an ABAP object (active version).',
    inputSchema: {
      type: 'object',
      properties: {
        objectType: { type: 'string', description: 'Object type: CLAS, INTF, DDLS, DCLS, BDEF, SRVD, TABL, STRU', enum: Object.keys(OBJECT_TYPES) },
        name: { type: 'string', description: 'Object name' },
      },
      required: ['objectType', 'name'],
    },
  },
  {
    name: 'syntax_check',
    description: 'Run ABAP syntax check on an object.',
    inputSchema: {
      type: 'object',
      properties: {
        objectType: { type: 'string', description: 'Object type', enum: Object.keys(OBJECT_TYPES) },
        name: { type: 'string', description: 'Object name' },
      },
      required: ['objectType', 'name'],
    },
  },
  {
    name: 'list_package',
    description: 'List all objects in a package.',
    inputSchema: {
      type: 'object',
      properties: {
        packageName: { type: 'string', description: 'Package name' },
      },
      required: ['packageName'],
    },
  },

  // Write operations (require SAP_ALLOW_WRITE=1)
  {
    name: 'create_object',
    description: 'Create new ABAP object (CLAS, INTF, DDLS). Requires SAP_ALLOW_WRITE=1.',
    inputSchema: {
      type: 'object',
      properties: {
        objectType: { type: 'string', description: 'Object type: CLAS, INTF, DDLS', enum: ['CLAS', 'INTF', 'DDLS'] },
        name: { type: 'string', description: 'Object name (e.g., ZCL_MY_CLASS)' },
        description: { type: 'string', description: 'Object description' },
        packageName: { type: 'string', description: 'Package name (must exist)' },
        transportRequest: { type: 'string', description: 'Transport request (required for Public Cloud)' },
        responsible: { type: 'string', description: 'Responsible user' },
      },
      required: ['objectType', 'name', 'description', 'packageName'],
    },
  },
  {
    name: 'update_source',
    description: 'Update object source code. Requires SAP_ALLOW_WRITE=1.',
    inputSchema: {
      type: 'object',
      properties: {
        objectType: { type: 'string', description: 'Object type', enum: Object.keys(OBJECT_TYPES) },
        name: { type: 'string', description: 'Object name' },
        source: { type: 'string', description: 'Complete source code' },
        transportRequest: { type: 'string', description: 'Transport request' },
      },
      required: ['objectType', 'name', 'source'],
    },
  },
  {
    name: 'activate_objects',
    description: 'Activate one or more objects. Requires SAP_ALLOW_WRITE=1.',
    inputSchema: {
      type: 'object',
      properties: {
        objects: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              type: { type: 'string', enum: Object.keys(OBJECT_TYPES) },
              name: { type: 'string' },
            },
            required: ['type', 'name'],
          },
        },
        transportRequest: { type: 'string', description: 'Transport request' },
      },
      required: ['objects'],
    },
  },
  {
    name: 'delete_object',
    description: 'Delete an object. Requires SAP_ALLOW_WRITE=1 and confirmation.',
    inputSchema: {
      type: 'object',
      properties: {
        objectType: { type: 'string', description: 'Object type', enum: Object.keys(OBJECT_TYPES) },
        name: { type: 'string', description: 'Object name' },
        transportRequest: { type: 'string', description: 'Transport request' },
        confirm: { type: 'boolean', description: 'Confirm deletion (required)', default: false },
      },
      required: ['objectType', 'name', 'confirm'],
    },
  },

  // CDS & RAP
  {
    name: 'get_cds_metadata',
    description: 'Get CDS view metadata (annotations, associations, etc.).',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'CDS view name' },
      },
      required: ['name'],
    },
  },
  {
    name: 'get_behavior_definition',
    description: 'Get RAP Behavior Definition source.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Behavior Definition name' },
      },
      required: ['name'],
    },
  },

  // OData Services
  {
    name: 'list_service_definitions',
    description: 'List all service definitions.',
    inputSchema: {
      type: 'object',
      properties: {
        pattern: { type: 'string', description: 'Search pattern (default: *)', default: '*' },
      },
    },
  },
  {
    name: 'get_service_definition',
    description: 'Get service definition source.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Service definition name' },
      },
      required: ['name'],
    },
  },

  // Utilities
  {
    name: 'get_type_info',
    description: 'Get ABAP type information (domain, data element, table type, structure).',
    inputSchema: {
      type: 'object',
      properties: {
        typeName: { type: 'string', description: 'Type name' },
      },
      required: ['typeName'],
    },
  },
  {
    name: 'get_where_used',
    description: 'Find where an object is used.',
    inputSchema: {
      type: 'object',
      properties: {
        objectName: { type: 'string', description: 'Object name' },
        objectType: { type: 'string', description: 'Object type', enum: Object.keys(OBJECT_TYPES) },
      },
      required: ['objectName', 'objectType'],
    },
  },
];

// List tools handler
server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools }));

// Call tool handler
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    switch (name) {
      // Authentication
      case 'login_browser': {
        const result = await adtClient.loginBrowser(args?.headless as boolean, args?.profileDir as string);
        return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
      }

      case 'check_connection': {
        const result = await adtClient.checkConnection();
        return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
      }

      // Search
      case 'search_objects': {
        if (!args?.query) throw new McpError(ErrorCode.InvalidParams, 'Query is required');
        const objectType = args?.objectType ? OBJECT_TYPES[args.objectType as keyof typeof OBJECT_TYPES] : undefined;
        const result = await adtClient.search(args.query as string, objectType, args?.maxResults as number);
        return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
      }

      // Object operations
      case 'get_source': {
        if (!args?.objectType || !args?.name) throw new McpError(ErrorCode.InvalidParams, 'objectType and name required');
        const objectType = OBJECT_TYPES[args.objectType as keyof typeof OBJECT_TYPES];
        const result = await adtClient.getSource(objectType, args.name as string);
        return { content: [{ type: 'text', text: result }] };
      }

      case 'syntax_check': {
        if (!args?.objectType || !args?.name) throw new McpError(ErrorCode.InvalidParams, 'objectType and name required');
        const objectType = OBJECT_TYPES[args.objectType as keyof typeof OBJECT_TYPES];
        const result = await adtClient.syntaxCheck(objectType, args.name as string);
        return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
      }

      case 'list_package': {
        if (!args?.packageName) throw new McpError(ErrorCode.InvalidParams, 'packageName required');
        const result = await adtClient.listPackage(args.packageName as string);
        return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
      }

      // Write operations
      case 'create_object': {
        if (!config.allowWrite) throw new McpError(ErrorCode.InvalidRequest, 'Write operations disabled. Set SAP_ALLOW_WRITE=1');
        if (!args?.objectType || !args?.name || !args?.description || !args?.packageName) {
          throw new McpError(ErrorCode.InvalidParams, 'objectType, name, description, packageName required');
        }
        const objectType = OBJECT_TYPES[args.objectType as keyof typeof OBJECT_TYPES];
        const result = await adtClient.createObject(
          objectType, args.name as string, args.description as string, args.packageName as string,
          args.transportRequest as string, args.responsible as string
        );
        return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
      }

      case 'update_source': {
        if (!config.allowWrite) throw new McpError(ErrorCode.InvalidRequest, 'Write operations disabled. Set SAP_ALLOW_WRITE=1');
        if (!args?.objectType || !args?.name || !args?.source) {
          throw new McpError(ErrorCode.InvalidParams, 'objectType, name, source required');
        }
        const objectType = OBJECT_TYPES[args.objectType as keyof typeof OBJECT_TYPES];
        const result = await adtClient.updateSource(objectType, args.name as string, args.source as string, args.transportRequest as string);
        return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
      }

      case 'activate_objects': {
        if (!config.allowWrite) throw new McpError(ErrorCode.InvalidRequest, 'Write operations disabled. Set SAP_ALLOW_WRITE=1');
        if (!args?.objects || !Array.isArray(args.objects) || args.objects.length === 0) throw new McpError(ErrorCode.InvalidParams, 'objects array required');
        const objects = (args.objects as Array<{type: string, name: string}>).map((o: any) => ({
          type: OBJECT_TYPES[o.type as keyof typeof OBJECT_TYPES],
          name: o.name as string,
        }));
        const result = await adtClient.activateObjects(objects, args.transportRequest as string);
        return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
      }

      case 'delete_object': {
        if (!config.allowWrite) throw new McpError(ErrorCode.InvalidRequest, 'Write operations disabled. Set SAP_ALLOW_WRITE=1');
        if (!args?.confirm) throw new McpError(ErrorCode.InvalidParams, 'Deletion must be confirmed with confirm=true');
        if (!args?.objectType || !args?.name) throw new McpError(ErrorCode.InvalidParams, 'objectType and name required');
        const objectType = OBJECT_TYPES[args.objectType as keyof typeof OBJECT_TYPES];
        const result = await adtClient.deleteObject(objectType, args.name as string, args.transportRequest as string);
        return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
      }

      // CDS & RAP
      case 'get_cds_metadata': {
        if (!args?.name) throw new McpError(ErrorCode.InvalidParams, 'name required');
        const result = await adtClient.getSource(OBJECT_TYPES.DDLS, args.name as string);
        return { content: [{ type: 'text', text: result }] };
      }

      case 'get_behavior_definition': {
        if (!args?.name) throw new McpError(ErrorCode.InvalidParams, 'name required');
        const result = await adtClient.getSource(OBJECT_TYPES.BDEF, args.name as string);
        return { content: [{ type: 'text', text: result }] };
      }

      // Services
      case 'list_service_definitions': {
        const pattern = args?.pattern as string || '*';
        const result = await adtClient.search(pattern, OBJECT_TYPES.SRVD, 100);
        return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
      }

      case 'get_service_definition': {
        if (!args?.name) throw new McpError(ErrorCode.InvalidParams, 'name required');
        const result = await adtClient.getSource(OBJECT_TYPES.SRVD, args.name as string);
        return { content: [{ type: 'text', text: result }] };
      }

      // Utilities
      case 'get_type_info': {
        if (!args?.typeName) throw new McpError(ErrorCode.InvalidParams, 'typeName required');
        const result = await adtClient.getTypeInfo(args.typeName as string);
        return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
      }

      case 'get_where_used': {
        if (!args?.objectName || !args?.objectType) throw new McpError(ErrorCode.InvalidParams, 'objectName and objectType required');
        const objectType = OBJECT_TYPES[args.objectType as keyof typeof OBJECT_TYPES];
        const result = await adtClient.getWhereUsed(args.objectName as string, objectType);
        return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
      }

      default:
        throw new McpError(ErrorCode.MethodNotFound, `Unknown tool: ${name}`);
    }
  } catch (error) {
    if (error instanceof AdtError) {
      throw new McpError(ErrorCode.InternalError, error.message);
    }
    if (error instanceof McpError) throw error;
    throw new McpError(ErrorCode.InternalError, error instanceof Error ? error.message : String(error));
  }
});

// Start server
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('MCP SAP Public Cloud server running...');
}

main().catch((error) => {
  console.error('Server error:', error);
  process.exit(1);
});