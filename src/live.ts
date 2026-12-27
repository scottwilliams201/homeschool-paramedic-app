// Live class games: talking to the database, and keeping every screen on the same clock.
import { useEffect, useRef, useState } from 'react';
import { backend } from './backend';

export type Shift = 'A' | 'B' | 'C';
export interface Seat { seat: number; name: string; team: Shift | null; role: string | null; move: unknown }
export interface LiveState {
  phase: 'lobby' | 'ask' | 'reveal' | 'done' | 'removed';
  n: number; title: string; kind: string; shared: unknown; players: number; host: boolean;
  opensIn: number | null;                                   // ms until the step opens; negative once it has
  list?: Seat[];                                            // the big screen only
  name?: string; team?: Shift | null; role?: string | null; move?: unknown;   // a phone only
}

async function call<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await backend!.rpc(name, args);
  if (error) throw error;
  return data as T;
}
export const live = {
  hosting: () => call<{ code: string; kind: string; title: string } | null>('live_hosting'),
  remove: (code: string, seat: number) => call<null>('live_remove', { p_code: code, p_seat: seat }),
  join: (code: string, name: string, team: Shift | null) => call<'code' | 'host' | 'full' | 'removed' | 'name' | 'team' | null>('live_join', { p_code: code, p_name: name, p_team: team }),
  // The host's screen runs the game and shares what the phones should show.
  open: (kind: string, title: string, teams: boolean, shared: unknown) => call<string>('live_open', { p_kind: kind, p_title: title, p_teams: teams, p_shared: shared }),
  share: (code: string, n: number, phase: 'lobby' | 'ask' | 'reveal' | 'done', shared: unknown) => call<null>('live_share', { p_code: code, p_n: n, p_phase: phase, p_shared: shared }),
  role: (code: string, seat: number, role: string | null) => call<null>('live_role', { p_code: code, p_seat: seat, p_role: role }),
  submit: (code: string, n: number, value: unknown) => call<boolean>('live_submit', { p_code: code, p_n: n, p_value: value }),
};

// Asks for the state about once a second. opensAt is on this device's clock, so a wrong phone clock doesn't matter.
export function useLive(code: string) {
  const [state, setState] = useState<LiveState | null>(null);
  const [opensAt, setOpensAt] = useState(0);
  const [gone, setGone] = useState(false);
  const [lost, setLost] = useState(false);
  const seen = useRef(-1);
  const poke = useRef(() => {});
  useEffect(() => {
    let stop = false, fails = 0, t: ReturnType<typeof setTimeout>, busy = false, again = false;
    const ask = async () => {
      if (busy) { again = true; return; }
      busy = true; clearTimeout(t);
      const sent = Date.now();
      let over = false;
      try {
        const s = await call<LiveState | null>('live_state', { p_code: code });
        if (stop) return;
        fails = 0; setLost(false);
        if (!s) { setGone(true); over = true; }
        else {
          // Set once per step, so the clock doesn't twitch with every reply.
          if (s.opensIn != null && s.n !== seen.current) { seen.current = s.n; setOpensAt((sent + Date.now()) / 2 + s.opensIn); }
          setState(s); over = s.phase === 'done' || s.phase === 'removed';
        }
      } catch { if (stop) return; if (++fails >= 3) setLost(true); }
      busy = false;
      if (!over) { t = setTimeout(ask, again ? 0 : 850 + Math.random() * 300); again = false; }
    };
    poke.current = ask; ask();
    return () => { stop = true; clearTimeout(t); };
  }, [code]);
  return { state, opensAt, gone, lost, refresh: () => poke.current() };
}

// Counts down to `until`, in whole seconds; never below zero.
export function useSeconds(until: number) {
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick(x => x + 1), 200); return () => clearInterval(t); }, []);
  return Math.max(0, Math.ceil((until - Date.now()) / 1000));
}
