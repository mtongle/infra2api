import { env, createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { describe, it, expect, beforeEach, vi } from "vitest";
import worker from "../src";

global.fetch = vi.fn();

describe("infra2api Worker", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("OPTIONS preflight", () => {
    it("returns 204 with CORS headers", async () => {
      const request = new Request("http://example.com/v1/chat/completions", {
        method: "OPTIONS",
        headers: { Origin: "https://example.com" },
      });
      const ctx = createExecutionContext();
      const response = await worker.fetch(request, env, ctx);
      await waitOnExecutionContext(ctx);
      expect(response.status).toBe(204);
      expect(response.headers.get("Access-Control-Allow-Origin")).toBe("https://example.com");
    });
  });

  describe("Health check", () => {
    it("returns 200 with status object", async () => {
      const request = new Request("http://example.com/health");
      const ctx = createExecutionContext();
      const response = await worker.fetch(request, env, ctx);
      await waitOnExecutionContext(ctx);
      expect(response.status).toBe(200);
      const body = await response.json();
      expect(body.status).toBe("ok");
    });
  });

  describe("Proxy requests", () => {
    it("forwards POST to DeepInfra with correct URL", async () => {
      const mockResponse = {
        ok: true,
        status: 200,
        headers: new Headers({ "content-type": "application/json" }),
        body: JSON.stringify({ id: "chat-123" }),
      };
      fetch.mockResolvedValue(mockResponse);

      const request = new Request("http://example.com/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer test" },
        body: JSON.stringify({ model: "test", messages: [] }),
      });
      const ctx = createExecutionContext();
      await worker.fetch(request, env, ctx);
      await waitOnExecutionContext(ctx);

      const fetchCall = fetch.mock.calls[0];
      expect(fetchCall[0]).toBe("https://api.deepinfra.com/v1/openai/chat/completions");
      expect(fetchCall[1].method).toBe("POST");
      expect(fetchCall[1].headers.get("Host")).toBe("api.deepinfra.com");
    });

    it("adds CORS headers to response", async () => {
      const mockResponse = {
        ok: true,
        status: 200,
        headers: new Headers({ "content-type": "application/json" }),
        body: "{}",
      };
      fetch.mockResolvedValue(mockResponse);

      const request = new Request("http://example.com/v1/models", {
        method: "GET",
        headers: { Origin: "https://app.example.com" },
      });
      const ctx = createExecutionContext();
      const response = await worker.fetch(request, env, ctx);
      await waitOnExecutionContext(ctx);

      expect(response.headers.get("Access-Control-Allow-Origin")).toBe("https://app.example.com");
    });
  });

  describe("Error handling", () => {
    it("returns 500 on network failure", async () => {
      fetch.mockRejectedValue(new Error("Network error"));

      const request = new Request("http://example.com/v1/chat/completions", { method: "POST" });
      const ctx = createExecutionContext();
      const response = await worker.fetch(request, env, ctx);
      await waitOnExecutionContext(ctx);

      expect(response.status).toBe(500);
      const body = await response.json();
      expect(body.error).toBe("Internal Server Error");
    });
  });
});
