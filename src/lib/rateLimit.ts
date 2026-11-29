/**
 * src/lib/rateLimit.ts
 * ============================================================
 * In-memory per-IP rate limiter for all /api/voice/* and /api/llm/* routes.
 *
 * INVARIANT: Every voice/LLM route MUST call checkRateLimit() before processing.
 * Uses a sliding-window approach with a Map. Resets on server restart (acceptable
 * for hackathon — replace with Redis for production).
 * ============================================================
 */

import type { RateLimitConfig, RateLimitResult } from "@/src/types/awaaz";
import { NextRequest } from "next/server";

interface RateLimitEntry {
  count: number;
  windowStart: number; // Unix ms
}

// Global in-memory store (persists across requests within the same server process)
const store = new Map<string, RateLimitEntry>();

const DEFAULT_CONFIG: RateLimitConfig = {
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS ?? "60000", 10),
  maxRequests: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS ?? "20", 10),
};

/**
 * Extracts the client IP from the request.
 * Uses x-forwarded-for first (behind a proxy), then x-real-ip, then falls back.
 */
export function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() ?? "unknown";
  }
  return req.headers.get("x-real-ip") ?? "unknown";
}

/**
 * Checks whether the given IP is within the rate limit window.
 * Mutates the store (increments counter or resets window).
 *
 * @param ip - Client IP address
 * @param config - Optional config override (uses env-based defaults)
 * @returns RateLimitResult with allowed, remaining, and resetAt
 */
export function checkRateLimit(
  ip: string,
  config: RateLimitConfig = DEFAULT_CONFIG
): RateLimitResult {
  const now = Date.now();
  const entry = store.get(ip);

  if (!entry || now - entry.windowStart >= config.windowMs) {
    // New window
    store.set(ip, { count: 1, windowStart: now });
    return {
      allowed: true,
      remaining: config.maxRequests - 1,
      resetAt: now + config.windowMs,
    };
  }

  if (entry.count >= config.maxRequests) {
    return {
      allowed: false,
      remaining: 0,
      resetAt: entry.windowStart + config.windowMs,
    };
  }

  entry.count += 1;
  return {
    allowed: true,
    remaining: config.maxRequests - entry.count,
    resetAt: entry.windowStart + config.windowMs,
  };
}

/**
 * Convenience wrapper: extracts IP from NextRequest and checks rate limit.
 * Returns a 429 Response if rate limited, or null if the request is allowed.
 *
 * Usage in route handlers:
 * ```ts
 * const limited = rateLimitRequest(req);
 * if (limited) return limited;
 * ```
 */
export function rateLimitRequest(
  req: NextRequest,
  config?: RateLimitConfig
): Response | null {
  const ip = getClientIp(req);
  const result = checkRateLimit(ip, config);

  if (!result.allowed) {
    return new Response(
      JSON.stringify({
        error: "Too many requests. Please wait before trying again.",
        resetAt: result.resetAt,
      }),
      {
        status: 429,
        headers: {
          "Content-Type": "application/json",
          "Retry-After": String(
            Math.ceil((result.resetAt - Date.now()) / 1000)
          ),
          "X-RateLimit-Limit": String(config?.maxRequests ?? DEFAULT_CONFIG.maxRequests),
          "X-RateLimit-Remaining": "0",
          "X-RateLimit-Reset": String(result.resetAt),
        },
      }
    );
  }

  return null;
}

/**
 * Clears all rate limit entries (useful for testing).
 * Not called in production.
 */
export function _clearStore(): void {
  store.clear();
}

export type { RateLimitConfig, RateLimitResult };

