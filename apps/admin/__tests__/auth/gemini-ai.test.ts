import { describe, it, expect, beforeEach, afterEach, mock } from "bun:test";
import { isAIConfigured, getAIProvider, chat, chatJsonWithRetry } from "@/lib/ai/client";

describe("Google Gemini AI Integration Tests", () => {
  const originalEnv = { ...process.env };
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    delete process.env.GEMINI_API_KEY;
    delete process.env.GOOGLE_API_KEY;
    delete process.env.AZURE_OPENAI_KEY;
    delete process.env.AZURE_OPENAI_ENDPOINT;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    globalThis.fetch = originalFetch;
  });

  it("should report AI not configured when all keys are unset", () => {
    expect(isAIConfigured()).toBe(false);
    expect(getAIProvider()).toBe("none");
  });

  it("should detect Google Gemini when GEMINI_API_KEY is present", () => {
    process.env.GEMINI_API_KEY = "test-gemini-key";
    expect(isAIConfigured()).toBe(true);
    expect(getAIProvider()).toBe("gemini");
  });

  it("should detect Google Gemini when GOOGLE_API_KEY is present", () => {
    process.env.GOOGLE_API_KEY = "test-google-key";
    expect(isAIConfigured()).toBe(true);
    expect(getAIProvider()).toBe("gemini");
  });

  it("should route chat request to Google Gemini OpenAI-compatible endpoint", async () => {
    process.env.GEMINI_API_KEY = "mock-gemini-key-123";
    process.env.GEMINI_MODEL = "gemini-2.5-flash";

    let interceptedUrl = "";
    let interceptedHeaders: any = {};
    let interceptedBody: any = {};

    globalThis.fetch = (async (url: any, init: any) => {
      interceptedUrl = String(url);
      interceptedHeaders = init?.headers || {};
      interceptedBody = JSON.parse(init?.body || "{}");

      return new Response(
        JSON.stringify({
          choices: [
            {
              message: { role: "assistant", content: "నమస్కారం! ఇది తాజా వార్త." },
              finish_reason: "stop",
            },
          ],
          usage: { prompt_tokens: 15, completion_tokens: 25, total_tokens: 40 },
          model: "gemini-2.5-flash",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as any;

    const result = await chat({
      messages: [{ role: "user", content: "వార్త రాయండి" }],
      temperature: 0.3,
      maxTokens: 500,
    });

    expect(interceptedUrl).toBe("https://generativelanguage.googleapis.com/v1beta/openai/chat/completions");
    expect(interceptedHeaders["Authorization"]).toBe("Bearer mock-gemini-key-123");
    expect(interceptedBody.model).toBe("gemini-2.5-flash");
    expect(interceptedBody.max_tokens).toBe(500);
    expect(interceptedBody.temperature).toBe(0.3);
    expect(result.content).toBe("నమస్కారం! ఇది తాజా వార్త.");
    expect(result.tokens.total).toBe(40);
  });

  it("should parse JSON with retry via chatJsonWithRetry using Gemini", async () => {
    process.env.GEMINI_API_KEY = "mock-gemini-key-123";

    globalThis.fetch = (async () => {
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                role: "assistant",
                content: JSON.stringify({
                  title_te: "తాజా వార్త శీర్షిక",
                  summary_te: "ముఖ్యమైన సారాంశం",
                }),
              },
              finish_reason: "stop",
            },
          ],
          usage: { prompt_tokens: 20, completion_tokens: 30, total_tokens: 50 },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as any;

    const parsed = await chatJsonWithRetry<{ title_te: string; summary_te: string }>(
      {
        messages: [{ role: "user", content: "Generate JSON news" }],
      },
      [1000]
    );

    expect(parsed.title_te).toBe("తాజా వార్త శీర్షిక");
    expect(parsed.summary_te).toBe("ముఖ్యమైన సారాంశం");
  });
});

