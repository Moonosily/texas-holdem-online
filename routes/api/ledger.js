/**
 * Player Ledger Route
 * GET /api/ledger/:playerId
 *
 * Returns a read-only transaction history for a player.
 * Backed by in-memory mock data — no DB required.
 */

const express = require('express');
const router = express.Router();

// ---------------------------------------------------------------------------
// Mock data store — keyed by playerId (string)
// In a real system this would be fetched from a DB.
// ---------------------------------------------------------------------------
const MOCK_LEDGER = {
  player1: [
    {
      id: 'txn_001',
      type: 'buy_in',
      amount: 10000,
      table: 'High Stakes #1',
      timestamp: new Date(Date.now() - 1000 * 60 * 90).toISOString(), // 90 min ago
      balance_after: 10000,
    },
    {
      id: 'txn_002',
      type: 'win',
      amount: 5500,
      table: 'High Stakes #1',
      timestamp: new Date(Date.now() - 1000 * 60 * 75).toISOString(),
      balance_after: 15500,
    },
    {
      id: 'txn_003',
      type: 'loss',
      amount: -3200,
      table: 'High Stakes #1',
      timestamp: new Date(Date.now() - 1000 * 60 * 60).toISOString(),
      balance_after: 12300,
    },
    {
      id: 'txn_004',
      type: 'win',
      amount: 8800,
      table: 'High Stakes #1',
      timestamp: new Date(Date.now() - 1000 * 60 * 45).toISOString(),
      balance_after: 21100,
    },
    {
      id: 'txn_005',
      type: 'loss',
      amount: -2100,
      table: 'Table #3',
      timestamp: new Date(Date.now() - 1000 * 60 * 30).toISOString(),
      balance_after: 19000,
    },
    {
      id: 'txn_006',
      type: 'buy_in',
      amount: 5000,
      table: 'Table #3',
      timestamp: new Date(Date.now() - 1000 * 60 * 20).toISOString(),
      balance_after: 24000,
    },
    {
      id: 'txn_007',
      type: 'cash_out',
      amount: -24000,
      table: 'Table #3',
      timestamp: new Date(Date.now() - 1000 * 60 * 5).toISOString(),
      balance_after: 0,
    },
  ],
};

// ---------------------------------------------------------------------------
// Helper: compute summary stats
// ---------------------------------------------------------------------------
function computeSummary(entries) {
  const wins = entries.filter((e) => e.type === 'win').reduce((s, e) => s + e.amount, 0);
  const losses = entries.filter((e) => e.type === 'loss').reduce((s, e) => s + Math.abs(e.amount), 0);
  const buyIns = entries.filter((e) => e.type === 'buy_in').reduce((s, e) => s + e.amount, 0);
  const cashOuts = entries.filter((e) => e.type === 'cash_out').reduce((s, e) => s + Math.abs(e.amount), 0);

  return {
    total_won: wins,
    total_lost: losses,
    total_buy_ins: buyIns,
    total_cash_outs: cashOuts,
    net: wins - losses,
    hands_played: entries.filter((e) => e.type === 'win' || e.type === 'loss').length,
  };
}

// ---------------------------------------------------------------------------
// GET /api/ledger/:playerId
// ---------------------------------------------------------------------------
router.get('/:playerId', (req, res) => {
  // TODO: replace with real auth middleware check, e.g. if (!req.user) return res.status(401)...
  const { playerId } = req.params;
  const { limit = 50, offset = 0, type } = req.query;

  const allEntries = MOCK_LEDGER[playerId] ?? [];

  // Optional filter by transaction type
  const filtered = type ? allEntries.filter((e) => e.type === type) : allEntries;

  // Paginate
  const lim = Math.min(parseInt(limit, 10), 100);
  const off = parseInt(offset, 10);
  const paginated = filtered.slice(off, off + lim);

  res.json({
    success: true,
    data: {
      transactions: paginated,
      summary: computeSummary(allEntries),
      pagination: {
        total: filtered.length,
        limit: lim,
        offset: off,
        has_more: off + lim < filtered.length,
      },
    },
  });
});

module.exports = router;