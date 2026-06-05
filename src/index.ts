/**
 * threefortune-mcp
 *
 * Exposes the 星読みAI three-fortune logic
 * (四柱推命 / 九星気学 / 紫微斗数 + cross analysis)
 * as MCP tools so Claude can compute readings directly.
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

import { registerHoshiyomiTools } from "./tools/hoshiyomi.js";

const server = new McpServer({
  name: "threefortune-mcp",
  version: "0.1.0",
});

registerHoshiyomiTools(server);

const transport = new StdioServerTransport();
await server.connect(transport);
