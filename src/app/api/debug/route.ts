import { NextResponse } from "next/server";
import fs from "fs";
import { db, DB_PATH, CWD, SEED_CHANNEL_COUNT, lastSeedError } from "@/lib/db";

export async function GET() {
  let channelCount = -1;
  let activeChannelCount = -1;
  let entryCount = -1;
  let sampleChannels: unknown[] = [];
  let queryError: string | null = null;

  try {
    channelCount = (
      db.prepare(`SELECT COUNT(*) as c FROM revenue_channels`).get() as { c: number }
    ).c;
    activeChannelCount = (
      db.prepare(`SELECT COUNT(*) as c FROM revenue_channels WHERE active = 1`).get() as {
        c: number;
      }
    ).c;
    entryCount = (
      db.prepare(`SELECT COUNT(*) as c FROM daily_entries`).get() as { c: number }
    ).c;
    sampleChannels = db
      .prepare(`SELECT id, name, slug, active FROM revenue_channels ORDER BY id LIMIT 10`)
      .all();
  } catch (err) {
    queryError = err instanceof Error ? `${err.message}\n${err.stack ?? ""}` : String(err);
  }

  return NextResponse.json({
    cwd: CWD,
    dbPath: DB_PATH,
    dbFileExists: fs.existsSync(DB_PATH),
    dbFileSizeBytes: fs.existsSync(DB_PATH) ? fs.statSync(DB_PATH).size : null,
    dataDirExists: fs.existsSync(require("path").dirname(DB_PATH)),
    dataDirListing: fs.existsSync(require("path").dirname(DB_PATH))
      ? fs.readdirSync(require("path").dirname(DB_PATH))
      : [],
    seedChannelCountBundledAtBuildTime: SEED_CHANNEL_COUNT,
    lastSeedError,
    liveDb: {
      channelCount,
      activeChannelCount,
      entryCount,
      sampleChannels,
      queryError,
    },
  });
}
