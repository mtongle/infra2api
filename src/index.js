import { getRandomCloudflareIP } from "./cloudflare-ips";
import { getCORSHeaders } from "./cors";
import { handleStreaming } from "./streaming";

const DEEPINFRA_BASE_URL = "https://api.deepinfra.com/v1/openai";
const DEEPINFRA_HOST = "api.deepinfra.com";

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: getCORSHeaders(request),
      });
    }

    try {
      const url = new URL(request.url);

      if (url.pathname === "/health") {
        return new Response(JSON.stringify({ status: "ok", timestamp: Date.now() }), {
          status: 200,
          headers: { "Content-Type": "application/json", ...getCORSHeaders(request) },
        });
      }

      const targetPath = url.pathname.replace(/^\/v1/, "") || "/chat/completions";
      const upstreamUrl = `${DEEPINFRA_BASE_URL}${targetPath}${url.search}`;

      const cloudflareIP = getRandomCloudflareIP();
      console.log(`Using Cloudflare CDN IP: ${cloudflareIP}`);

      const newHeaders = new Headers(request.headers);
      newHeaders.delete("Host");
      newHeaders.set("Host", DEEPINFRA_HOST);
      newHeaders.set("X-Forwarded-For", cloudflareIP);
      newHeaders.set("X-Real-IP", cloudflareIP);

      const upstreamResp = await fetch(upstreamUrl, {
        method: request.method,
        headers: newHeaders,
        body: request.body,
        redirect: "follow",
      });

      const contentType = upstreamResp.headers.get("Content-Type") || "";
      const isEventStream = contentType.toLowerCase().includes("text/event-stream");

      if (isEventStream) {
        return handleStreaming(upstreamResp, getCORSHeaders(request));
      }

      const respHeaders = new Headers(upstreamResp.headers);
      const corsObj = getCORSHeaders(request);
      for (const [key, value] of Object.entries(corsObj)) {
        respHeaders.set(key, value);
      }

      return new Response(upstreamResp.body, {
        status: upstreamResp.status,
        statusText: upstreamResp.statusText,
        headers: respHeaders,
      });
    } catch (error) {
      console.error("Proxy error:", error);
      return new Response(
        JSON.stringify({ error: "Internal Server Error", message: error.message }),
        { status: 500, headers: { "Content-Type": "application/json" } }
      );
    }
  },
};
