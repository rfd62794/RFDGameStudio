// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)

import { describe, it, expect, beforeEach } from 'vitest';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import App from '../../examples/ledger/src/App';
import { wrapWithArcadeShell } from '../../packages/arcade-shell/src/wrap';
import { loadLedgerRun, recordBestResult, saveLedgerRun, loadBestResult } from '../../examples/ledger/src/arcadeSave';
import { generateInitialMarket } from '../../examples/ledger/src/utils';

describe('ledger arcade shell smoke', () => {
  beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
  });

  it('loads the wrapped Ledger title', async () => {
    const Wrapped = wrapWithArcadeShell(App, {
      gameId: 'ledger',
      title: 'Ledger',
      lcdScanlines: false,
    });
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () => {
      root.render(<Wrapped />);
    });
    expect(container.querySelector('[data-arcade-shell="ledger"]')).toBeTruthy();
    expect(container.textContent).toContain('Ledger');
    expect(container.querySelector('[data-testid="arcade-title"]')).toBeTruthy();
    root.unmount();
  });

  it('autosaves a day-end run and keeps the best result on the shell savefile', () => {
    saveLedgerRun({
      day: 2,
      timeOfDay: 100,
      isDayActive: false,
      capital: 1200,
      debt: 2400,
      graceDaysRemaining: 4,
      shopTier: 1,
      inventory: [],
      lots: [],
      market: generateInitialMarket(),
      history: [],
      runStatus: 'playing',
      defeatReason: 'unpaid',
      repaidToday: 0,
      isLockedOut: false,
      salesToday: 200,
      purchasesToday: 0,
      upgradesSpentToday: 0,
      showDayEndSummary: true,
      spawnedMidday1: false,
      spawnedMidday2: false,
      activeNews: null,
      dailyReport: { day: 2, sales: 200, purchases: 0, interestAccrued: 0, interestPaid: 0, upgradesSpent: 0 },
    });
    expect(loadLedgerRun()?.day).toBe(2);
    expect(recordBestResult(1200, 2400)).toBe(-1200);
    expect(recordBestResult(800, 2400)).toBe(-1200);
    expect(loadBestResult()).toBe(-1200);
  });
});
