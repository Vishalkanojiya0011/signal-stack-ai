import { NextResponse } from "next/server";
import { AIProviderNotConfiguredError, AIProviderUnavailableError } from "@/lib/ai/types";

export function handleApiError(err: unknown) {
  if (err instanceof AIProviderUnavailableError) {
    return NextResponse.json(
      {
        error: err.message,
        code: "AI_PROVIDER_UNAVAILABLE",
        retryable: true,
      },
      { status: 503, headers: { "Retry-After": "60" } }
    );
  }

  if (err instanceof AIProviderNotConfiguredError) {
    return NextResponse.json(
      {
        error: err.message,
        code: "AI_PROVIDER_NOT_CONFIGURED",
      },
      { status: 428 }
    );
  }

  const message = err instanceof Error ? err.message : "Unexpected server error";
  return NextResponse.json({ error: message }, { status: 500 });
}

export function normalizeWebsiteUrl(raw: string): { websiteUrl: string; domain: string } {
  const trimmed = raw.trim();
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  const parsed = new URL(withProtocol);
  return {
    websiteUrl: parsed.origin + (parsed.pathname === "/" ? "" : parsed.pathname),
    domain: parsed.hostname.replace(/^www\./, ""),
  };
}
