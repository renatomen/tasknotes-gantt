import type { LegendLayout, LegendPosition } from '../../src/bases/legendLayout';
import * as legend from './legendDriver';

/** DSL for specs about the legend of an open Gantt. */
export interface Legend {
  /** The sides the user can move the legend to, with "(chosen)" after the one in use. */
  sidesOffered(): string[];
  pick(side: LegendPosition): Promise<void>;
  /** Presses keys one after the other, starting on the chosen side. */
  pressOnChosenSide(...keys: string[]): Promise<void>;
  /** Where the user sees the legend. */
  place(): LegendLayout;
  /** The name of the control the next key goes to. */
  inFocus(): string;
  /** The names of all controls the legend offers. */
  controls(): string[];
  /** What a screen reader calls the list of entries. */
  entriesAnnouncedAs(): string;
}

const openedLegend: Legend = {
  sidesOffered: legend.readSides,
  pick: legend.pickSide,
  pressOnChosenSide: legend.pressOnChosenSide,
  place: legend.readPlace,
  inFocus: legend.readFocus,
  controls: legend.readControls,
  entriesAnnouncedAs: legend.readEntriesName,
};

/** Opens the legend beside the chart, or over all of it with "full". */
export async function openLegend({ at }: { at: LegendLayout }): Promise<Legend> {
  await legend.open(at);
  return openedLegend;
}
