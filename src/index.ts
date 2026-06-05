/**
 * portfolio-mcp
 *
 * Bridges StockLens and 星読みAI to Claude via MCP.
 * Day 1: 星読みAI tools only (StockLens coming Day 2).
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

import { registerHoshiyomiTools } from "./tools/hoshiyomi.js";

const server = new McpServer({
  name: "portfolio-mcp",
  version: "0.1.0",
});

registerHoshiyomiTools(server);

const transport = new StdioServerTransport();
await server.connect(transport);
