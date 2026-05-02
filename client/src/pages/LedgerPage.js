import React, { useState, useEffect, useCallback } from 'react';
import './LedgerPage.css';

// ---------------------------------------------------------------------------
// Config — adjust playerId source to match your existing auth context
// ---------------------------------------------------------------------------
const PLAYER_ID = 'player1'; // Replace with: useAuth().user.id or similar

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const TYPE_META = {
  buy_in:   { label: 'Buy In',   color: 'var(--teal)',   icon: '⬆' },
  win:      { label: 'Win',      color: 'var(--green)',  icon: '🏆' },
  loss:     { label: 'Loss',     color: 'var(--red)',    icon: '📉' },
  cash_out: { label: 'Cash Out', color: 'var(--yellow)', icon: '💰' },
};

function formatChips(n) {
  const abs = Math.abs(n);
  const sign = n < 0 ? '-' : n > 0 ? '+' : '';
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000)     return `${sign}${(abs / 1_000).toFixed(1)}K`;
  return `${sign}${abs.toLocaleString()}`;
}

function formatDate(iso) {
  const d = new Date(iso);
  return d.toLocaleString('en-US', {
    month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

// ---------------------------------------------------------------------------
// Stat Card
// ---------------------------------------------------------------------------
function StatCard({ label, value, accent }) {
  return (
    <div className="stat-card" style={{ '--accent': accent }}>
      <span className="stat-label">{label}</span>
      <span className="stat-value">{value}</span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Wallet Verify Button (optional Web3)
// ---------------------------------------------------------------------------
function WalletVerify({ onVerified }) {
  const [status, setStatus] = useState('idle'); // idle | loading | verified | error
  const [address, setAddress] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  // Check existing session status on mount
  useEffect(() => {
    fetch('/api/wallet/status', { credentials: 'include' })
      .then(r => r.json())
      .then(d => {
        if (d.data?.verified) {
          setStatus('verified');
          setAddress(d.data.address);
          onVerified?.(d.data.address);
        }
      })
      .catch(() => {});
  }, []);

  const handleVerify = useCallback(async () => {
    setStatus('loading');
    setErrorMsg('');
    try {
      if (!window.ethereum) throw new Error('No wallet detected. Install MetaMask.');

      const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' });
      const addr = accounts[0];

      // 1. Get nonce
      const nonceRes = await fetch(`/api/wallet/nonce?address=${addr}`, { credentials: 'include' });
      const nonceData = await nonceRes.json();
      if (!nonceData.success) throw new Error(nonceData.error);

      // 2. Sign message (EIP-191 personal_sign)
      const { ethereum } = window;
      const signature = await ethereum.request({
        method: 'personal_sign',
        params: [nonceData.data.message, addr],
      });

      // 3. Verify on server
      const verifyRes = await fetch('/api/wallet/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ address: addr, signature }),
      });
      const verifyData = await verifyRes.json();
      if (!verifyData.success) throw new Error(verifyData.error);

      setStatus('verified');
      setAddress(addr);
      onVerified?.(addr);
    } catch (err) {
      setStatus('error');
      setErrorMsg(err.message);
    }
  }, []);

  if (status === 'verified') {
    return (
      <div className="wallet-badge verified">
        <span className="badge-icon">✓</span>
        <span>Verified</span>
        <span className="wallet-addr">{address?.slice(0, 6)}…{address?.slice(-4)}</span>
      </div>
    );
  }

  return (
    <div className="wallet-verify-wrap">
      <button
        className={`wallet-btn ${status}`}
        onClick={handleVerify}
        disabled={status === 'loading'}
      >
        {status === 'loading' ? 'Signing…' : '🔗 Verify Wallet'}
      </button>
      {status === 'error' && <span className="wallet-error">{errorMsg}</span>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main Ledger Page
// ---------------------------------------------------------------------------
export default function LedgerPage() {
  const [data, setData]       = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState(null);
  const [filter, setFilter]   = useState('all');
  const [walletAddr, setWalletAddr] = useState(null);

  const fetchLedger = useCallback(async (type) => {
    setLoading(true);
    setError(null);
    try {
      const params = type && type !== 'all' ? `?type=${type}` : '';
      const res = await fetch(`/api/ledger/${PLAYER_ID}${params}`, { credentials: 'include' });
      if (!res.ok) throw new Error(`Server error: ${res.status}`);
      const json = await res.json();
      if (!json.success) throw new Error(json.error ?? 'Unknown error');
      setData(json.data);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchLedger(filter); }, [filter]);

  const summary = data?.summary;

  return (
    <div className="ledger-page">
      {/* Header */}
      <div className="ledger-header">
        <div className="header-left">
          <h1 className="ledger-title">
            <span className="title-accent">◈</span> Player Ledger
          </h1>
          <p className="ledger-subtitle">Your complete transaction history</p>
        </div>
        <div className="header-right">
          <WalletVerify onVerified={setWalletAddr} />
        </div>
      </div>

      {/* Summary Cards */}
      {summary && (
        <div className="stats-row">
          <StatCard label="Net P&L"     value={formatChips(summary.net)}            accent={summary.net >= 0 ? 'var(--green)' : 'var(--red)'} />
          <StatCard label="Total Won"   value={formatChips(summary.total_won)}      accent="var(--green)" />
          <StatCard label="Total Lost"  value={formatChips(summary.total_lost)}     accent="var(--red)" />
          <StatCard label="Hands"       value={summary.hands_played}                accent="var(--teal)" />
        </div>
      )}

      {/* Filter tabs */}
      <div className="filter-tabs">
        {['all', 'win', 'loss', 'buy_in', 'cash_out'].map(t => (
          <button
            key={t}
            className={`tab ${filter === t ? 'active' : ''}`}
            onClick={() => setFilter(t)}
          >
            {t === 'all' ? 'All' : TYPE_META[t]?.label ?? t}
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="ledger-table-wrap">
        {loading && (
          <div className="ledger-state">
            <div className="spinner" />
            <span>Loading transactions…</span>
          </div>
        )}

        {error && (
          <div className="ledger-state error">
            <span>⚠ {error}</span>
            <button className="retry-btn" onClick={() => fetchLedger(filter)}>Retry</button>
          </div>
        )}

        {!loading && !error && data?.transactions?.length === 0 && (
          <div className="ledger-state">No transactions found.</div>
        )}

        {!loading && !error && data?.transactions?.length > 0 && (
          <table className="ledger-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Type</th>
                <th>Table</th>
                <th className="num">Amount</th>
                <th className="num">Balance</th>
              </tr>
            </thead>
            <tbody>
              {data.transactions.map((txn, i) => {
                const meta = TYPE_META[txn.type] ?? { label: txn.type, color: '#fff', icon: '·' };
                return (
                  <tr key={txn.id} style={{ animationDelay: `${i * 40}ms` }}>
                    <td className="date-cell">{formatDate(txn.timestamp)}</td>
                    <td>
                      <span className="type-badge" style={{ color: meta.color, borderColor: meta.color }}>
                        {meta.icon} {meta.label}
                      </span>
                    </td>
                    <td className="table-cell">{txn.table}</td>
                    <td className="num" style={{ color: txn.amount >= 0 ? 'var(--green)' : 'var(--red)' }}>
                      {formatChips(txn.amount)}
                    </td>
                    <td className="num balance-cell">{txn.balance_after?.toLocaleString() ?? '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Pagination info */}
      {data?.pagination && (
        <div className="pagination-info">
          Showing {data.transactions.length} of {data.pagination.total} transactions
        </div>
      )}
    </div>
  );
}