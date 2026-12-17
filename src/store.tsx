import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Log, CaseLog } from './model';
import { CONFIG } from './config';

export interface Video { url: string; title?: string }
export interface Req { at: number; note?: string }

interface State {
  ready: boolean;
  log: Log;
  record: (qid: string, ok: boolean) => void;
  reset: () => void;
  videos: Record<string, Video>;
  reqs: Record<string, Req>;
  addReq: (topic: string, note: string) => void;
  diagnosticDone: boolean;
  caseLog: CaseLog;
  recordCase: (id: string, score: number) => void;
  setDiagnosticDone: () => void;
}

const K = { log: 'psh.log.v1', reqs: 'psh.reqs.v1', videos: 'psh.videos.v1', diag: 'psh.diag.v1', cases: 'psh.cases.v1' };
const Ctx = createContext<State | null>(null);
export const useStore = () => useContext(Ctx)!;

const safeParse = <T,>(s: string | null, d: T): T => { try { return s ? JSON.parse(s) ?? d : d; } catch { return d; } };
const httpsOnly = (m: Record<string, Video>) => {
  const out: Record<string, Video> = {};
  for (const [k, v] of Object.entries(m || {})) if (v && typeof v.url === 'string' && /^https:\/\//i.test(v.url)) out[k] = { url: v.url, title: typeof v.title === 'string' ? v.title : undefined };
  return out;
};

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [log, setLog] = useState<Log>({});
  const [reqs, setReqs] = useState<Record<string, Req>>({});
  const [videos, setVideos] = useState<Record<string, Video>>({});
  const [diagnosticDone, setDiag] = useState(false);
  const [caseLog, setCaseLog] = useState<CaseLog>({});

  useEffect(() => {
    (async () => {
      const [l, r, v, d, c] = await Promise.all([K.log, K.reqs, K.videos, K.diag, K.cases].map(k => AsyncStorage.getItem(k).catch(() => null)));
      setLog(safeParse(l, {})); setReqs(safeParse(r, {})); setVideos(httpsOnly(safeParse(v, {}))); setDiag(d === '1'); setCaseLog(safeParse(c, {}));
      setReady(true);
      if (CONFIG.videosUrl) {
        try {
          const res = await fetch(CONFIG.videosUrl, { cache: 'no-store' } as RequestInit);
          if (res.ok) { const m = httpsOnly(await res.json()); setVideos(m); AsyncStorage.setItem(K.videos, JSON.stringify(m)).catch(() => {}); }
        } catch {}
      }
    })();
  }, []);

  const record = useCallback((qid: string, ok: boolean) => {
    setLog(prev => {
      const next = { ...prev, [qid]: [...(prev[qid] || []), ok ? 1 : 0].slice(-5) };
      AsyncStorage.setItem(K.log, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);
  const reset = useCallback(() => {
    setLog({}); setDiag(false); setCaseLog({});
    AsyncStorage.multiRemove([K.log, K.diag, K.cases]).catch(() => {});
  }, []);
  const addReq = useCallback((topic: string, note: string) => {
    setReqs(prev => {
      const next = { ...prev, [topic]: { at: Date.now(), note: note.slice(0, 500) || undefined } };
      AsyncStorage.setItem(K.reqs, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);
  const recordCase = useCallback((id: string, score: number) => {
    setCaseLog(prev => {
      const next = { ...prev, [id]: { score, at: Date.now(), tries: (prev[id]?.tries || 0) + 1 } };
      AsyncStorage.setItem(K.cases, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);
  const setDiagnosticDone = useCallback(() => { setDiag(true); AsyncStorage.setItem(K.diag, '1').catch(() => {}); }, []);

  return <Ctx.Provider value={{ ready, log, record, reset, videos, reqs, addReq, diagnosticDone, setDiagnosticDone, caseLog, recordCase }}>{children}</Ctx.Provider>;
}
