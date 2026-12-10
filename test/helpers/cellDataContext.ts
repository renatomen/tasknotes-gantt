import type { CellDataContext } from '../../src/bases/cellRender';

/**
 * A cell-data context naming only what a test cares about: every other part
 * takes its default (conventional cells, en-US dates, no TaskNotes vault zone).
 */
export function buildCellDataContext(
  given: Pick<CellDataContext, 'extractor'> & Partial<CellDataContext>,
): CellDataContext {
  return {
    resolveRenderType: () => ({ display: 'conventional', tags: false }),
    dateLocale: 'en-US',
    vaultTimeZone: undefined,
    ...given,
  };
}
