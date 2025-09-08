import dotenv from "dotenv";
import Koa from "koa";
import cors from "@koa/cors";
import { Request, Response } from "koa";
import bodyParser from "koa-bodyparser";
import serve from "koa-static";
import path from "path";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { createServer } from "./create-server.js";

// Environment setup
dotenv.config();
const PORT = process.env.PORT || 3000;

// Initialize Koa app
const app = new Koa();

// Middleware setup
app.use(bodyParser());
app.use(serve(path.join(process.cwd(), "public")));
app.use(
  cors({
    origin: "*",
    allowMethods: "*",
    allowHeaders: "Authorization, Origin, Content-Type, Accept, *",
  })
);

// Initialize transport
const transport = new StreamableHTTPServerTransport({
  sessionIdGenerator: undefined, // set to undefined for stateless servers
});

// MCP endpoint middleware
app.use(async (ctx, next) => {
  if (ctx.path === "/mcp") {
    if (ctx.method === "POST") {
      console.log("Received MCP request:", ctx.request.body);
      try {
        // Convert Koa context to Express-like request/response for MCP transport

        await transport.handleRequest(ctx.req, ctx.res, ctx.request.body);
      } catch (error) {
        console.error("Error handling MCP request:", error);
        if (!ctx.headerSent) {
          ctx.status = 500;
          ctx.body = {
            jsonrpc: "2.0",
            error: {
              code: -32603,
              message: "Internal server error",
            },
            id: null,
          };
        }
      }
    } else {
      console.log(`Received ${ctx.method} MCP request`);
      ctx.status = 405;
      ctx.body = {
        jsonrpc: "2.0",
        error: {
          code: -32000,
          message: "Method not allowed.",
        },
        id: null,
      };
    }
  } else {
    await next();
  }
});

const { server } = createServer();

// Server setup
const setupServer = async () => {
  try {
    await server.connect(transport);
    console.log("Server connected successfully");
  } catch (error) {
    console.error("Failed to set up the server:", error);
    throw error;
  }
};

// Start server
setupServer()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`MCP Streamable HTTP Server listening on port ${PORT}`);
    });
  })
  .catch((error) => {
    console.error("Failed to start server:", error);
    process.exit(1);
  });

// Handle server shutdown
process.on("SIGINT", async () => {
  console.log("Shutting down server...");
  try {
    console.log(`Closing transport`);
    await transport.close();
  } catch (error) {
    console.error(`Error closing transport:`, error);
  }

  try {
    await server.close();
    console.log("Server shutdown complete");
  } catch (error) {
    console.error("Error closing server:", error);
  }
  process.exit(0);
});
