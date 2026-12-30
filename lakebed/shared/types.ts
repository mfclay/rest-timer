export type SavedSession = { startTime: number; updatedAt: number; deleted: boolean; json: string };
export type SavedSettings = { updatedAt: number; json: string };
export type Changes = { sessions: SavedSession[]; settings: SavedSettings | null };
export type AccountState =
  | { status: "out" | "refused" }
  | { status: "in"; data: { sessions: SavedSession[]; settings: SavedSettings | null } };
