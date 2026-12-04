#!/usr/bin/env node
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const marker = process.env.TNG_TURN_MARKER;
if (marker) {
  try {
    mkdirSync(dirname(marker), { recursive: true });
    writeFileSync(marker, `${new Date().toISOString()}\n`);
  } catch (error) {
    process.stderr.write(`turn-ended-marker: ${error.message}\n`);
  }
}
