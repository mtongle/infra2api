/**
 * Handle Server-Sent Events (SSE) streaming response passthrough.
 * Uses TransformStream to pipe upstream bytes directly to the client
 * without buffering the entire response body.
 */
export function handleStreaming(upstreamResp, corsHeaders) {
  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter();
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();

  const reader = upstreamResp.body.getReader();

  pumpStream(reader, writer, encoder, decoder);

  const respHeaders = new Headers({
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });

  for (const [key, value] of Object.entries(corsHeaders)) {
    respHeaders.set(key, value);
  }

  return new Response(readable, {
    status: upstreamResp.status,
    headers: respHeaders,
  });
}

async function pumpStream(reader, writer, encoder, decoder) {
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = decoder.decode(value, { stream: true });
      await writer.write(encoder.encode(chunk));
    }
  } catch (error) {
    console.error("Stream error:", error);
  } finally {
    try {
      await writer.close();
    } catch {
      // Writer already closed — ignore
    }
  }
}
