// The big screen for Run the Call, connected to a class room.
import React, { useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { C } from '../theme';
import { Btn } from '../ui';
import { live, useLive } from '../live';
import { confirm } from '../dialog';
import { CallBoard } from './CallBoard';
import { Call } from './engine';

export function CallHost({ code, calls, leave }: { code: string; calls: Call[]; leave: () => void }) {
  const { state: g, opensAt, gone, lost, refresh } = useLive(code);
  const { width, height } = useWindowDimensions();
  const [failed, setFailed] = useState(false);
  const k = Math.max(0.55, Math.min(2, width / 1280, height / 720));
  const send = async (f: () => Promise<unknown>) => { try { await f(); setFailed(false); } catch { setFailed(true); } refresh(); };
  const wait = (t: string) => <View style={s.mid}><Text style={s.t}>{t}</Text>{gone && <Btn title="Close" onPress={leave} />}</View>;
  return (
    <View style={[s.fill, { padding: 28 * k }]}>
      {(lost || failed) && <Text style={{ color: C.warn, textAlign: 'center', fontSize: 18 * k }}>Trouble connecting. Trying again…</Text>}
      {gone ? wait('This game has ended.') : !g ? wait('Opening…') : g.phase === 'done' && !g.shared ? <>{wait('Game over')}<Btn title="Close" onPress={leave} /></> : (
        <CallBoard g={g} opensAt={opensAt} k={k} code={code} calls={calls} act={{
          share: (n, phase, shared) => send(() => live.share(code, n, phase, shared)),
          role: (seat, role) => send(() => live.role(code, seat, role)),
          remove: p => confirm(`Remove ${p.name}?`, 'They can’t rejoin this game.', 'Remove', () => { send(() => live.remove(code, p.seat)); }),
          end: () => confirm('End this game?', 'Everyone will leave the call.', 'End game', () => { live.share(code, g.n, 'done', g.shared).catch(() => {}).then(leave); }),
          leave,
        }} />
      )}
    </View>
  );
}
const s = StyleSheet.create({
  fill: { flex: 1, backgroundColor: C.bg },
  mid: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 20 },
  t: { color: C.ink, fontSize: 28, fontWeight: '700' },
});
