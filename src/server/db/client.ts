import "server-only";
import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { eq } from "drizzle-orm";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { getConfig } from "@/server/config";
import * as schema from "./schema";

export type Db = BetterSQLite3Database<typeof schema>;
type Cached = { db: Db; sqlite: Database.Database; file: string };
const store = globalThis as typeof globalThis & { __quorentDb?: Cached };

/**
 * The app was called RevenueLens before, and databases made then keep their file name.
 * They are used where they are, because moving a SQLite file apart from its write-ahead log can lose data.
 */
function databaseFile(dataDir: string): string {
  const current = path.join(dataDir, "quorent.db");
  const former = path.join(dataDir, "revenuelens.db");
  return !fs.existsSync(current) && fs.existsSync(former) ? former : current;
}

/** Opens the database on first use and applies pending migrations. */
export function getDb(): Db {
  const { dataDir } = getConfig();
  const file = databaseFile(dataDir);
  if (store.__quorentDb?.file === file) return store.__quorentDb.db;
  fs.mkdirSync(dataDir, { recursive: true });
  const sqlite = new Database(file);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("busy_timeout = 5000");
  // Deleted customer text is overwritten, not just unlinked from the file.
  sqlite.pragma("secure_delete = ON");
  const db = drizzle(sqlite, { schema });
  migrate(db, { migrationsFolder: path.join(/* turbopackIgnore: true */ process.cwd(), "drizzle") });
  sqlite.pragma("foreign_keys = ON");
  // Extraction runs live in this process, so any still marked as running were cut off when it last stopped.
  db.update(schema.analysisRuns).set({ status: "failed", error: "Interrupted because Quorent stopped." }).where(eq(schema.analysisRuns.status, "running")).run();
  store.__quorentDb = { db, sqlite, file };
  return db;
}

/** Removes deleted content that may still sit in the write-ahead log. */
export function purgeDeleted(): void {
  store.__quorentDb?.sqlite.pragma("wal_checkpoint(TRUNCATE)");
}

export function closeDb(): void {
  store.__quorentDb?.sqlite.close();
  delete store.__quorentDb;
}
