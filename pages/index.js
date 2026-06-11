import { useState, useEffect, useRef } from 'react';
import Head from 'next/head';

const CHECKS = [
  { key: 'seal', label: 'Seal intact', icon: '🔒' },
  { key: 'expiry', label: 'Not expired', icon: '📅' },
  { key: 'packaging', label: 'Packaging undamaged', icon: '📦' },
  { key: 'labels', label: 'Labels readable', icon: '🏷️' },
];

const STATUS_CONFIG = {
  Resellable: { color: '#0F6E56', bg: '#E1F5EE', border: '#5DCAA5', icon: '✅' },
  Quarantine:  { color: '#854F0B', bg: '#FAEEDA', border: '#EF9F27', icon: '⚠️' },
  Discard:     { color: '#A32D2D', bg: '#FCEBEB', border: '#F09595', icon: '🚫' },
};

export default function Home() {
  const [tab, setTab] = useState('log');
  const [productName, setProductName] = useState('');
  const [batchNo, setBatchNo] = useState('');
  const [mrp, setMrp] = useState('');
  const [returnReason, setReturnReason] = useState('');
  const [checks, setChecks] = useState({ seal: null, expiry: null, packaging: null, labels: null });
  const [photo, setPhoto] = useState(null);
  const [photoBase64, setPhotoBase64] = useState(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [returns, setReturns] = useState([]);
  const [elapsed, setElapsed] = useState(0);
  const [timerActive, setTimerActive] = useState(false);
  const [decisionTime, setDecisionTime] = useState(null);
  const startRef = useRef(null);
  const timerRef = useRef(null);

  useEffect(() => {
    const saved = localStorage.getItem('returnshield_returns');
    if (saved) setReturns(JSON.parse(saved));
  }, []);

  useEffect(() => {
    localStorage.setItem('returnshield_returns', JSON.stringify(returns));
  }, [returns]);

  function startTimer() {
    if (timerActive) return;
    setTimerActive(true);
    startRef.current = Date.now();
    timerRef.current = setInterval(() => {
      setElapsed(Math.round((Date.now() - startRef.current) / 1000));
    }, 500);
  }

  function stopTimer() {
    clearInterval(timerRef.current);
    const t = Math.round((Date.now() - startRef.current) / 1000);
    setDecisionTime(t);
    return t;
  }

  function handleCheck(key) {
    startTimer();
    setChecks(prev => {
      const cur = prev[key];
      return { ...prev, [key]: cur === null ? true : cur === true ? false : null };
    });
  }

  function handlePhoto(e) {
    startTimer();
    const file = e.target.files[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPhoto(url);
    const reader = new FileReader();
    reader.onload = ev => setPhotoBase64(ev.target.result);
    reader.readAsDataURL(file);
  }

  async function classify() {
    if (!productName.trim()) { alert('Please enter the product name.'); return; }
    setLoading(true);
    const t = stopTimer();
    const checkSummary = CHECKS.map(c =>
      `${c.label}: ${checks[c.key] === true ? 'PASS' : checks[c.key] === false ? 'FAIL' : 'not checked'}`
    ).join(', ');
    try {
      const res = await fetch('/api/classify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productName, batchNo, mrp: parseFloat(mrp) || 0, returnReason, checkSummary, photoBase64 }),
      });
      const data = await res.json();
      setResult({ ...data, decisionTime: t });
    } catch {
      const fails = Object.values(checks).filter(v => v === false).length;
      const passes = Object.values(checks).filter(v => v === true).length;
      let status = 'Quarantine';
      let reason = 'Mixed results — pharmacist review needed.';
      if (fails === 0 && passes >= 3) { status = 'Resellable'; reason = 'All checks passed. Safe to return to shelf.'; }
      if (checks.seal === false || checks.expiry === false) { status = 'Discard'; reason = 'Critical check failed. Must be discarded.'; }
      setResult({ status, reason, loss: status === 'Discard' ? (parseFloat(mrp) || 80) : 0, decisionTime: t });
    }
    setLoading(false);
  }

  function saveAndReset() {
    if (!result) return;
    const entry = {
      id: Date.now(),
      productName, batchNo, mrp: parseFloat(mrp) || 0, checks,
      status: result.status, reason: result.reason, loss: result.loss || 0,
      decisionTime: result.decisionTime, photo,
      timestamp: new Date().toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' }),
    };
    setReturns(prev => [entry, ...prev]);
    setProductName(''); setBatchNo(''); setMrp(''); setReturnReason('');
    setChecks({ seal: null, expiry: null, packaging: null, labels: null });
    setPhoto(null); setPhotoBase64(null); setResult(null);
    setElapsed(0); setTimerActive(false); setDecisionTime(null);
    clearInterval(timerRef.current);
    setTab('dashboard');
  }

  const totalLoss = returns.reduce((s, r) => s + (r.loss || 0), 0);
  const byStatus = { Resellable: 0, Quarantine: 0, Discard: 0 };
  returns.forEach(r => { if (byStatus[r.status] !== undefined) byStatus[r.status]++; });
  const avgTime = returns.filter(r => r.decisionTime).length
    ? Math.round(returns.filter(r => r.decisionTime).reduce((s, r) => s + r.decisionTime, 0) / returns.filter(r => r.decisionTime).length)
    : null;

  return (
    <>
      <Head>
        <title>ReturnShield — PM Pharmacy</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>
      <div style={{ minHeight: '100vh', background: '#F8F9FA' }}>
        <nav style={{ background: '#fff', borderBottom: '1px solid #E9ECEF', padding: '0 1.5rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: 56, position: 'sticky', top: 0, zIndex: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 32, height: 32, background: '#1D9E75', borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16 }}>🛡️</div>
            <div>
              <div style={{ fontWeight: 600, fontSize: 15, lineHeight: 1 }}>ReturnShield</div>
              <div style={{ fontSize: 11, color: '#6C757D', lineHeight: 1, marginTop: 2 }}>PM Pharmacy · OKC Finternship</div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 4, background: '#F1F3F5', borderRadius: 8, padding: 3 }}>
            {['log', 'dashboard'].map(t => (
              <button key={t} onClick={() => setTab(t)} style={{ padding: '5px 16px', borderRadius: 6, border: tab === t ? '1px solid #E9ECEF' : 'none', background: tab === t ? '#fff' : 'transparent', fontWeight: tab === t ? 600 : 400, fontSize: 13, color: tab === t ? '#1D9E75' : '#6C757D', cursor: 'pointer' }}>
                {t === 'log' ? '📋 Log Return' : '📊 Dashboard'}
              </button>
            ))}
          </div>
        </nav>

        <div style={{ maxWidth: 640, margin: '0 auto', padding: '1.25rem 1rem' }}>
          {tab === 'log' && (
            <div>
              {timerActive && !result && (
                <div style={{ background: '#E1F5EE', border: '1px solid #5DCAA5', borderRadius: 10, padding: '10px 14px', marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: '#0F6E56' }}>
                  ⏱️ Inspection in progress — <strong>{elapsed}s</strong> elapsed
                </div>
              )}
              <div style={card}>
                <div style={cardTitle}>📦 Product Details</div>
                <label style={lbl}>Product Name <span style={{ color: '#E24B4A' }}>*</span></label>
                <input style={inp} value={productName} onChange={e => { setProductName(e.target.value); startTimer(); }} placeholder="e.g. Dolo 650mg Strip x3" />
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 12 }}>
                  <div>
                    <label style={lbl}>Batch / Lot No.</label>
                    <input style={inp} value={batchNo} onChange={e => setBatchNo(e.target.value)} placeholder="e.g. B2024031" />
                  </div>
                  <div>
                    <label style={lbl}>MRP (₹)</label>
                    <input style={inp} type="number" value={mrp} onChange={e => setMrp(e.target.value)} placeholder="e.g. 95" />
                  </div>
                </div>
              </div>
              <div style={card}>
                <div style={cardTitle}>🔍 Inspection Checklist</div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  {CHECKS.map(c => {
                    const state = checks[c.key];
                    const isPass = state === true;
                    const isFail = state === false;
                    return (
                      <button key={c.key} onClick={() => handleCheck(c.key)} style={{ padding: '12px 14px', borderRadius: 8, border: `1.5px solid ${isPass ? '#5DCAA5' : isFail ? '#F09595' : '#E9ECEF'}`, background: isPass ? '#E1F5EE' : isFail ? '#FCEBEB' : '#F8F9FA', cursor: 'pointer', textAlign: 'left', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                        <span style={{ fontSize: 13, fontWeight: 500, color: isPass ? '#0F6E56' : isFail ? '#A32D2D' : '#343A40' }}>{c.icon} {c.label}</span>
                        <span style={{ fontSize: 12, fontWeight: 600, color: isPass ? '#0F6E56' : isFail ? '#A32D2D' : '#ADB5BD' }}>{isPass ? '✓ Pass' : isFail ? '✗ Fail' : '—'}</span>
                      </button>
                    );
                  })}
                </div>
                <div style={{ fontSize: 11, color: '#6C757D', marginTop: 8 }}>Tap once = Pass · Tap again = Fail · Tap again = Reset</div>
              </div>
              <div style={card}>
                <div style={cardTitle}>📸 Photo Evidence <span style={{ fontWeight: 400, fontSize: 12, color: '#6C757D' }}>(optional — AI reads it)</span></div>
                <label style={{ display: 'block', border: '1.5px dashed #ADB5BD', borderRadius: 8, padding: '1.25rem', textAlign: 'center', cursor: 'pointer', background: '#F8F9FA' }}>
                  <input type="file" accept="image/*" onChange={handlePhoto} style={{ display: 'none' }} />
                  {photo ? <img src={photo} alt="product" style={{ maxHeight: 160, borderRadius: 6, objectFit: 'cover' }} /> : <div style={{ color: '#6C757D', fontSize: 13 }}>📷 Tap to upload product photo</div>}
                </label>
              </div>
              <div style={card}>
                <div style={cardTitle}>💬 Customer Return Reason <span style={{ fontWeight: 400, fontSize: 12, color: '#6C757D' }}>(optional)</span></div>
                <textarea style={{ ...inp, resize: 'vertical', minHeight: 72 }} value={returnReason} onChange={e => setReturnReason(e.target.value)} placeholder="e.g. Customer said product didn't work, returned after 2 days" />
              </div>
              {!result && (
                <button onClick={classify} disabled={loading} style={{ width: '100%', padding: '13px 0', background: loading ? '#ADB5BD' : '#1D9E75', color: '#fff', border: 'none', borderRadius: 10, fontSize: 15, fontWeight: 600, cursor: loading ? 'not-allowed' : 'pointer', marginBottom: 16 }}>
                  {loading ? '🤖 AI is analysing...' : '✨ Classify with AI'}
                </button>
              )}
              {result && (() => {
                const cfg = STATUS_CONFIG[result.status];
                const saved = Math.max(0, 360 - result.decisionTime);
                return (
                  <div style={{ background: cfg.bg, border: `1.5px solid ${cfg.border}`, borderRadius: 12, padding: '1.25rem', marginBottom: 16 }}>
                    <div style={{ fontSize: 22, fontWeight: 700, color: cfg.color }}>{cfg.icon} {result.status}</div>
                    <div style={{ fontSize: 13, color: cfg.color, marginTop: 6, lineHeight: 1.5 }}>{result.reason}</div>
                    {result.loss > 0 && <div style={{ marginTop: 8, fontSize: 13, fontWeight: 600, color: '#A32D2D' }}>📉 Estimated loss: ₹{result.loss}</div>}
                    <div style={{ marginTop: 10, display: 'inline-flex', alignItems: 'center', gap: 6, background: '#E1F5EE', padding: '4px 12px', borderRadius: 20, fontSize: 12, color: '#0F6E56', fontWeight: 500 }}>
                      ⚡ Decision in {result.decisionTime}s — saved ~{Math.round(saved / 60)} min vs manual
                    </div>
                    <div style={{ display: 'flex', gap: 10, marginTop: 14 }}>
                      <button onClick={saveAndReset} style={{ flex: 1, padding: '10px 0', background: '#1D9E75', color: '#fff', border: 'none', borderRadius: 8, fontWeight: 600, fontSize: 14, cursor: 'pointer' }}>✅ Confirm & Save</button>
                      <button onClick={() => { setResult(null); setTimerActive(false); setElapsed(0); clearInterval(timerRef.current); }} style={{ flex: 1, padding: '10px 0', background: '#fff', color: '#343A40', border: '1px solid #E9ECEF', borderRadius: 8, fontWeight: 500, fontSize: 14, cursor: 'pointer' }}>🔄 Re-inspect</button>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {tab === 'dashboard' && (
            <div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 14 }}>
                {[
                  { label: 'Total Inspected', value: returns.length, unit: 'returns', color: '#343A40' },
                  { label: 'Avg Decision Time', value: avgTime ? avgTime + 's' : '—', unit: 'per return', color: '#1D9E75', sub: avgTime ? 'vs 5–7 min manual' : '' },
                  { label: 'Resellable', value: byStatus.Resellable, unit: 'recovered', color: '#0F6E56' },
                  { label: 'Loss Documented', value: '₹' + Math.round(totalLoss), unit: 'from discards', color: '#A32D2D' },
                ].map((m, i) => (
                  <div key={i} style={{ background: '#fff', border: '1px solid #E9ECEF', borderRadius: 10, padding: '14px 16px' }}>
                    <div style={{ fontSize: 11, color: '#6C757D', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 4 }}>{m.label}</div>
                    <div style={{ fontSize: 26, fontWeight: 600, color: m.color, lineHeight: 1 }}>{m.value}</div>
                    <div style={{ fontSize: 11, color: '#ADB5BD', marginTop: 3 }}>{m.unit}</div>
                    {m.sub && <div style={{ fontSize: 11, color: '#1D9E75', marginTop: 2 }}>↑ {m.sub}</div>}
                  </div>
                ))}
              </div>
              {returns.length > 0 && (
                <div style={{ background: '#fff', border: '1px solid #E9ECEF', borderRadius: 10, padding: '14px 16px', marginBottom: 14 }}>
                  <div style={{ fontSize: 12, color: '#6C757D', marginBottom: 10, fontWeight: 500, textTransform: 'uppercase', letterSpacing: '0.04em' }}>Outcome Breakdown</div>
                  <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
                    {[['Resellable', byStatus.Resellable, '#1D9E75'], ['Quarantine', byStatus.Quarantine, '#EF9F27'], ['Discard', byStatus.Discard, '#E24B4A']].map(([label, val, color]) => (
                      <div key={label} style={{ flex: 1, textAlign: 'center', padding: '8px 4px', borderRadius: 8, background: color + '15', border: `1px solid ${color}40` }}>
                        <div style={{ fontSize: 20, fontWeight: 700, color }}>{val}</div>
                        <div style={{ fontSize: 11, color, fontWeight: 500 }}>{label}</div>
                      </div>
                    ))}
                  </div>
                  <div style={{ height: 8, borderRadius: 4, background: '#F1F3F5', overflow: 'hidden', display: 'flex' }}>
                    {[['#1D9E75', byStatus.Resellable], ['#EF9F27', byStatus.Quarantine], ['#E24B4A', byStatus.Discard]].map(([color, val], i) => (
                      <div key={i} style={{ width: `${(val / returns.length) * 100}%`, background: color, transition: 'width 0.5s' }} />
                    ))}
                  </div>
                </div>
              )}
              {avgTime && returns.length > 0 && (
                <div style={{ background: '#E1F5EE', border: '1px solid #5DCAA5', borderRadius: 10, padding: '10px 14px', marginBottom: 14, fontSize: 13, color: '#0F6E56' }}>
                  ⚡ <strong>~{Math.round((360 - avgTime) * returns.length / 60)} minutes saved</strong> across {returns.length} inspections vs manual process
                </div>
              )}
              <div style={{ background: '#fff', border: '1px solid #E9ECEF', borderRadius: 10, overflow: 'hidden' }}>
                <div style={{ padding: '12px 16px', borderBottom: '1px solid #E9ECEF', fontSize: 12, fontWeight: 600, color: '#6C757D', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Inspection History</div>
                {returns.length === 0 ? (
                  <div style={{ padding: '2.5rem 1rem', textAlign: 'center', color: '#ADB5BD', fontSize: 13 }}>No returns logged yet.<br />Use Log Return to add your first.</div>
                ) : returns.map((r, i) => {
                  const cfg = STATUS_CONFIG[r.status];
                  return (
                    <div key={r.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px', borderBottom: i < returns.length - 1 ? '1px solid #F1F3F5' : 'none' }}>
                      <div style={{ width: 40, height: 40, borderRadius: 8, background: '#F1F3F5', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', flexShrink: 0 }}>
                        {r.photo ? <img src={r.photo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <span style={{ fontSize: 20 }}>💊</span>}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 600, fontSize: 14, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.productName}</div>
                        <div style={{ fontSize: 12, color: '#6C757D', marginTop: 1 }}>{r.timestamp}{r.batchNo ? ` · ${r.batchNo}` : ''}{r.mrp ? ` · ₹${r.mrp}` : ''}</div>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4, flexShrink: 0 }}>
                        <span style={{ background: cfg.bg, color: cfg.color, border: `1px solid ${cfg.border}`, borderRadius: 20, padding: '3px 10px', fontSize: 12, fontWeight: 600 }}>{cfg.icon} {r.status}</span>
                        {r.decisionTime && <span style={{ fontSize: 11, color: '#ADB5BD' }}>⚡ {r.decisionTime}s</span>}
                        {r.loss > 0 && <span style={{ fontSize: 11, color: '#A32D2D', fontWeight: 600 }}>-₹{r.loss}</span>}
                      </div>
                    </div>
                  );
                })}
              </div>
              {returns.length > 0 && (
                <button onClick={() => { if (confirm('Clear all data?')) setReturns([]); }} style={{ marginTop: 12, width: '100%', padding: '10px 0', background: 'transparent', color: '#ADB5BD', border: '1px solid #E9ECEF', borderRadius: 8, fontSize: 13, cursor: 'pointer' }}>
                  🗑️ Clear all data (testing only)
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
}

const card = { background: '#fff', border: '1px solid #E9ECEF', borderRadius: 10, padding: '1rem 1.25rem', marginBottom: 12 };
const cardTitle = { fontSize: 12, fontWeight: 600, color: '#6C757D', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 10 };
const lbl = { display: 'block', fontSize: 13, fontWeight: 500, color: '#343A40', marginBottom: 5 };
const inp = { width: '100%', padding: '9px 12px', border: '1.5px solid #E9ECEF', borderRadius: 8, fontSize: 14, color: '#212529', background: '#fff', display: 'block' };