// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
import React, { useEffect, useState } from 'react';
import { Clock, Coins, Crown, TrendingUp, LogIn, Info, RotateCcw } from 'lucide-react';
import { TASK_TIERS, multiplierForLevel, costForLevel, type TaskTierKey } from '../lib/kingdomRules';
import {
  GUEST_SPEEDUP, GUEST_ACTIONS_PER_DAY, assign, collect, buyMultiplier, guestDuration, loadGuest, newGuestState,
  remainingSeconds, saveGuest, type GuestState,
} from '../lib/guestKingdom';

const store = () => {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage : null;
  } catch {
    return null;
  }
};

/**
 * Guest view: the core loop (expedition timer, gold, reward multiplier, kingdom contribution) playable in one tap
 * without a Google account. Local to this tab; the signed-in build is where the server-authoritative rules live.
 */
export const GuestKingdom: React.FC<{ onSignIn: () => void }> = ({ onSignIn }) => {
  const [s, setS] = useState<GuestState>(() => loadGuest(store()));
  const [tier, setTier] = useState<TaskTierKey>('quick');
  const [now, setNow] = useState(() => Date.now());
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => saveGuest(store(), s), [s]);
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, []);

  const act = (f: () => GuestState, ok?: (n: GuestState) => string) => {
    try {
      const n = f();
      setS(n);
      setMsg(ok ? { ok: true, text: ok(n) } : null);
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    }
  };

  const left = remainingSeconds(s, now);
  const busy = !!s.task;
  const ready = busy && left === 0;
  const pct = s.task ? Math.min(100, ((s.task.duration - left) / s.task.duration) * 100) : 0;
  const cost = costForLevel(s.multiplierLevel);
  const mult = multiplierForLevel(s.multiplierLevel);

  return (
    <div id="hok-guest" className="max-w-3xl mx-auto space-y-4 py-2 sm:py-4">
      <div className="flex items-start gap-2.5 rounded-2xl border border-sky-500/30 bg-sky-950/40 p-3 text-xs text-sky-200">
        <Info className="w-4 h-4 shrink-0 mt-0.5 text-sky-400" />
        <p>
          <b>Guest kingdom.</b> The same expedition and treasury rules as the signed-in game, run in this tab with
          timers {GUEST_SPEEDUP}x faster. Nothing is saved to the server. Sign in for server-validated timers, atomic
          gold, daily kingdom evaluation and festivals.
        </p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
        {[
          { icon: <Coins className="w-4 h-4 text-amber-400" />, label: 'Gold', value: s.gold.toLocaleString(), id: 'hok-guest-gold' },
          { icon: <TrendingUp className="w-4 h-4 text-emerald-400" />, label: 'Multiplier', value: `x${mult.toFixed(1)}`, id: 'hok-guest-mult' },
          { icon: <Crown className="w-4 h-4 text-indigo-300" />, label: 'Kingdom', value: s.kingdomContribution.toLocaleString(), id: 'hok-guest-kingdom' },
          { icon: <Clock className="w-4 h-4 text-sky-300" />, label: 'Actions', value: `${s.actionsRemaining}/${GUEST_ACTIONS_PER_DAY}`, id: 'hok-guest-actions' },
        ].map((c) => (
          <div key={c.label} className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
            <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-slate-400">{c.icon}{c.label}</div>
            <div id={c.id} className="mt-1 font-mono text-lg font-bold text-slate-100">{c.value}</div>
          </div>
        ))}
      </div>

      <section className="rounded-2xl border border-amber-500/30 bg-slate-900/80 p-4 space-y-3">
        <h2 className="text-sm font-bold text-amber-200">Expedition</h2>
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Expedition length">
          {(Object.keys(TASK_TIERS) as TaskTierKey[]).map((t) => (
            <button
              key={t}
              type="button"
              role="radio"
              aria-checked={tier === t}
              disabled={busy}
              onClick={() => setTier(t)}
              className={`min-h-[56px] rounded-xl border px-2 py-2 text-left text-xs transition disabled:opacity-50 ${tier === t ? 'border-amber-400 bg-amber-500/15 text-amber-100' : 'border-slate-700 bg-slate-950 text-slate-300'}`}
            >
              <span className="block font-bold capitalize">{t}</span>
              <span className="block text-[10px] text-slate-400">{guestDuration(t)}s · {TASK_TIERS[t].baseGold} gold</span>
            </button>
          ))}
        </div>
        <div className="h-2 rounded-full bg-slate-800 overflow-hidden" aria-hidden="true">
          <div className="h-full bg-gradient-to-r from-amber-500 to-emerald-400 transition-all" style={{ width: `${pct}%` }} />
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          {!busy ? (
            <button id="hok-guest-send" type="button" onClick={() => act(() => assign(s, tier, Date.now()))} className="min-h-[48px] flex-1 rounded-xl bg-amber-500 font-bold text-slate-950 hover:bg-amber-400">
              Send {tier} expedition
            </button>
          ) : (
            <button
              id="hok-guest-collect"
              type="button"
              onClick={() => {
                try {
                  const r = collect(s, Date.now());
                  setS(r.state);
                  setMsg({ ok: true, text: `+${r.gold} gold and +${r.contribution} to the kingdom.` });
                } catch (e) {
                  setMsg({ ok: false, text: (e as Error).message });
                }
              }}
              className={`min-h-[48px] flex-1 rounded-xl font-bold ${ready ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400' : 'bg-slate-800 text-slate-300'}`}
            >
              {ready ? 'Collect gold' : `Returning in ${left}s`}
            </button>
          )}
          <button
            id="hok-guest-buy"
            type="button"
            onClick={() => act(() => buyMultiplier(s), (n) => `Multiplier now x${multiplierForLevel(n.multiplierLevel).toFixed(1)}.`)}
            className="min-h-[48px] flex-1 rounded-xl border border-emerald-500/40 bg-emerald-500/10 font-semibold text-emerald-200 disabled:opacity-50"
            disabled={s.gold < cost}
          >
            Buy +10% multiplier ({cost} gold)
          </button>
        </div>
        {msg && (
          <p role="status" className={`text-xs ${msg.ok ? 'text-emerald-300' : 'text-rose-300'}`}>{msg.text}</p>
        )}
      </section>

      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
        <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">House log</h2>
        <ul className="space-y-1 font-mono text-[11px] text-slate-300">
          {s.log.map((l, i) => <li key={i}>{l}</li>)}
        </ul>
      </section>

      <div className="flex flex-col sm:flex-row gap-2">
        <button type="button" onClick={onSignIn} className="min-h-[48px] flex-1 rounded-xl border border-amber-500/40 bg-slate-900 font-semibold text-amber-200 flex items-center justify-center gap-2">
          <LogIn className="w-4 h-4" /> Sign in with Google to play for real
        </button>
        <button type="button" onClick={() => { setS(newGuestState()); setMsg(null); }} className="min-h-[48px] rounded-xl border border-slate-700 bg-slate-900 px-4 text-sm text-slate-300 flex items-center justify-center gap-2">
          <RotateCcw className="w-4 h-4" /> Start over
        </button>
      </div>
    </div>
  );
};
