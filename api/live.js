// /api/live — Live Bet Log ring buffer (in-memory, max 200 bets)
// Vercel file-based route: served directly at /api/live

const LIVE_BETS = [];
const LIVE_MAX  = 200;

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', '*');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method === 'DELETE') {
    LIVE_BETS.length = 0;
    return res.status(200).json({ status: 'OK', cleared: true });
  }

  if (req.method === 'POST') {
    let b = req.body || {};
    if (typeof b === 'string') { try { b = JSON.parse(b); } catch {} }
    if (b && (b.period || b.status)) {
      const entry = {
        period:       String(b.period       || '').slice(-6),
        mode:         b.mode                || '?',
        prediction:   b.prediction          || '?',
        stake:        b.stake               || 0,
        status:       b.status              || 'PENDING',
        actualNumber: b.actualNumber        ?? null,
        actualSize:   b.actualSize          || null,
        isExact:      !!b.isExact,
        confidence:   b.confidence          || null,
        ts:           Date.now()
      };
      const existingIdx = entry.period
        ? LIVE_BETS.findIndex(x => x.period === entry.period && x.mode === entry.mode)
        : -1;
      if (existingIdx !== -1) {
        LIVE_BETS[existingIdx] = entry;
      } else {
        LIVE_BETS.unshift(entry);
        if (LIVE_BETS.length > LIVE_MAX) LIVE_BETS.length = LIVE_MAX;
      }
    }
    return res.status(200).json({ status: 'OK', total: LIVE_BETS.length });
  }

  // GET — return full log
  return res.status(200).json({ status: 'OK', bets: LIVE_BETS });
};
