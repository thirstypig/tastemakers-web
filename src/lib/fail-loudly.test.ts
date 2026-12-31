import { afterEach, describe, expect, it, vi } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { failLoudly, watchedFetch } from "./fail-loudly";

/** The real Supabase client over a stubbed network, because the bug is in how that client reports failure. */
const sb = () =>
  createClient("https://db.example", "anon", { auth: { persistSession: false }, global: { fetch: watchedFetch } });

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const readOne = failLoudly(async (id: number) => {
  const { data } = await sb().from("restaurants").select("id").eq("id", id).single();
  return data;
});

afterEach(() => vi.unstubAllGlobals());

describe("failLoudly", () => {
  it("passes a normal result through", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({ id: 7 })));
    await expect(readOne(7)).resolves.toEqual({ id: 7 });
  });

  it("treats a missing row as an answer, so the page can still say Not Found", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({ code: "PGRST116", message: "no rows" }, 406)));
    await expect(readOne(7)).resolves.toBeNull();
  });

  // 500 rather than 503: the Supabase client retries a 503 itself, slowly.
  it.each([500, 401, 429])("throws on HTTP %i instead of reporting no rows", async (status) => {
    vi.stubGlobal("fetch", vi.fn(async () => json({ message: "down" }, status)));
    await expect(readOne(7)).rejects.toThrow(`HTTP ${status}`);
  });

  it("keeps one visitor's failure away from another's result", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: URL | string) =>
      String(url).includes("eq.1") ? json({ message: "down" }, 500) : json({ id: 2 })));
    const [bad, good] = await Promise.allSettled([readOne(1), readOne(2)]);
    expect(bad.status).toBe("rejected");
    expect(good).toEqual({ status: "fulfilled", value: { id: 2 } });
  });
});
