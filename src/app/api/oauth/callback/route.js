import { NextResponse } from "next/server";

const TTL_MS = 10 * 60 * 1000;
const GLOBAL_KEY = "__9routerOAuthCallbacks";

function getCallbacks() {
  if (!globalThis[GLOBAL_KEY]) {
    globalThis[GLOBAL_KEY] = new Map();
  }
  return globalThis[GLOBAL_KEY];
}

function pruneExpired() {
  const callbacks = getCallbacks();
  const now = Date.now();
  for (const [state, entry] of callbacks.entries()) {
    if (!entry?.timestamp || now - entry.timestamp > TTL_MS) {
      callbacks.delete(state);
    }
  }
}

export async function POST(request) {
  try {
    const body = await request.json();
    const { state } = body || {};

    if (!state || typeof state !== "string") {
      return NextResponse.json({ error: "Missing state" }, { status: 400 });
    }

    pruneExpired();
    getCallbacks().set(state, { ...body, timestamp: Date.now() });

    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const state = searchParams.get("state");

  if (!state) {
    return NextResponse.json({ error: "Missing state" }, { status: 400 });
  }

  pruneExpired();
  const callbacks = getCallbacks();
  const entry = callbacks.get(state);
  if (!entry) {
    return NextResponse.json({ status: "pending" });
  }

  callbacks.delete(state);
  return NextResponse.json({ status: "done", data: entry });
}
