// The account: one person's sessions and settings, kept the same on every device they sign in on.
// src/js/sync.js decides what to send and take. Here, a save only ever replaces an older version.
import { boolean, capsule, endpoint, mutation, number, query, string, table, userId } from "lakebed/server";
import { files } from "../shared/page";
import type { AccountState, Changes } from "../shared/types";

// Lakebed gives the whole app 1 MiB and can't limit who signs in, so only the owner may store
// anything. OWNER_ID is set on the server. Without it, nobody can.
function isOwner(ctx: { auth: { isSignedIn: boolean; userId: string | null }; env: Record<string, string | undefined> }) {
  return ctx.auth.isSignedIn && !!ctx.env.OWNER_ID && ctx.auth.userId === ctx.env.OWNER_ID;
}
function serve(path: keyof typeof files) {
  const { type, base64 } = files[path];
  return endpoint({ method: "GET", path: `/${path}` }, () =>
    new Response(Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)), { headers: { "Content-Type": type } }));
}

export default capsule({
  name: "Rest Timer",

  schema: {
    // json is a whole session as the app saves it, or "" once it's deleted. changedAt is the app's
    // updatedAt, a name Lakebed keeps for itself.
    sessions: table({
      ownerId: userId(),
      startTime: number(),
      changedAt: number(),
      deleted: boolean(),
      json: string()
    }).index("by_owner_start", ["ownerId", "startTime"]),
    settings: table({ ownerId: userId(), changedAt: number(), json: string() }).index("by_owner", ["ownerId"])
  },

  queries: {
    account: query(async (ctx): Promise<AccountState> => {
      if (!ctx.auth.isSignedIn) return { status: "out" };
      if (!isOwner(ctx)) {
        ctx.log.warn("Refused an account that isn't OWNER_ID", { userId: ctx.auth.userId });
        return { status: "refused" };
      }
      const { userId } = ctx.auth.requireSignedIn();
      const sessions = await ctx.db.sessions.withIndex("by_owner_start", (q) => q.eq("ownerId", userId)).collect();
      const settings = await ctx.db.settings.withIndex("by_owner", (q) => q.eq("ownerId", userId)).first();
      return {
        status: "in",
        data: {
          sessions: sessions.map(({ startTime, changedAt, deleted, json }) => ({ startTime, updatedAt: changedAt, deleted, json })),
          settings: settings ? { updatedAt: settings.changedAt, json: settings.json } : null
        }
      };
    })
  },

  mutations: {
    save: mutation(async (ctx, { sessions, settings }: Changes) => {
      if (!isOwner(ctx)) throw new Error("This account can't save here.");
      const { userId } = ctx.auth.requireSignedIn();
      for (const { startTime, updatedAt, deleted, json } of sessions) {
        const row = await ctx.db.sessions.withIndex("by_owner_start", (q) => q.eq("ownerId", userId).eq("startTime", startTime)).first();
        if (!row) await ctx.db.sessions.insert({ ownerId: userId, startTime, changedAt: updatedAt, deleted, json });
        else if (updatedAt > row.changedAt) await ctx.db.sessions.update(row.id, { changedAt: updatedAt, deleted, json });
      }
      if (settings) {
        const { updatedAt, json } = settings;
        const row = await ctx.db.settings.withIndex("by_owner", (q) => q.eq("ownerId", userId)).first();
        if (!row) await ctx.db.settings.insert({ ownerId: userId, changedAt: updatedAt, json });
        else if (updatedAt > row.changedAt) await ctx.db.settings.update(row.id, { changedAt: updatedAt, json });
      }
    })
  },

  // What a Home Screen icon needs. Lakebed serves the page and favicon.svg itself.
  endpoints: {
    manifest: serve("manifest.webmanifest"),
    icon180: serve("icons/icon-180.png"),
    icon192: serve("icons/icon-192.png"),
    icon512: serve("icons/icon-512.png")
  }
});
