import type { LegendLayout, LegendPosition } from '../../src/bases/legendLayout';
import * as legend from './legendDriver';

/** DSL for specs about the legend of an open Gantt. */
export interface Legend {
  /** The sides the user can move the legend to, with "(chosen)" after the one in use. */
  sidesOffered(): string[];
  pick(side: LegendPosition): Promise<void>;
  /** Presses a key on the chosen side, which it first reaches by keyboard. */
  pressOnChosenSide(key: string): Promise<void>;
  /** Where the user sees the legend. */
  place(): LegendLayout;
  /** The name of the control the next key goes to. */
  inFocus(): string;
  /** The names of all controls the legend offers. */
  controls(): string[];
  /** The words the user sees on those controls. */
  captions(): string[];
  /** What a screen reader calls the list of entries. */
  entriesAnnouncedAs(): string;
  /** The names of the entries whose sample bar carries a dot in its corner. */
  entriesDrawnWithCornerDot(): string[];
}

const openedLegend: Legend = {
  sidesOffered: legend.readSides,
  pick: legend.pickSide,
  pressOnChosenSide: legend.pressOnChosenSide,
  place: legend.readPlace,
  inFocus: legend.readFocus,
  controls: legend.readControls,
  captions: legend.readCaptions,
  entriesAnnouncedAs: legend.readEntriesName,
  entriesDrawnWithCornerDot: legend.readEntriesWithCornerDot,
};

/** Opens the legend beside the chart, or over all of it with "full". */
export async function openLegend({ at }: { at: LegendLayout }): Promise<Legend> {
  await legend.open(at);
  return openedLegend;
}
