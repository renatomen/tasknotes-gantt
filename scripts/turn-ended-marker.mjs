#!/usr/bin/env node
/**
 * Stop hook: records that a session's turn ended, at the path the session
 * driver named for it. The driver closes a session only once a turn ended
 * after its hand-over was written, because a session can write the hand-over
 * before its last action. Outside a driver run nothing names a path, and the
 * hook does nothing.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const marker = process.env.TNG_TURN_MARKER;
if (marker) {
  try {
    mkdirSync(dirname(marker), { recursive: true });
    writeFileSync(marker, `${new Date().toISOString()}\n`);
  } catch {
    // Without the marker the driver waits until its iteration limit and then
    // reports the session as stalled, leaving it open; nothing here can do better.
  }
}
