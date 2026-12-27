// Questions on the big screen for the class to answer out loud. The instructor shows the answer and moves on.
// No phones, clock or score on purpose: see Class games in the README.
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { C } from '../theme';
import { GameQ } from '../games/engine';
import { Monitor } from '../Monitor';
import { Tracing } from './Game';

export function CallItOut({ title, qs, close }: { title: string; qs: GameQ[]; close: () => void }) {
  const { width, height } = useWindowDimensions();
  const k = Math.max(0.55, Math.min(2, width / 1280, height / 720));      // everything grows with the projector
  const [i, setI] = useState(0);
  const [hints, setHints] = useState(false);
  const [shown, setShown] = useState(false);
  const q = qs[i % qs.length];
  const x = (size: number, more: object = {}) => ({ color: C.ink, fontSize: size * k, lineHeight: size * k * 1.28, fontWeight: '700' as const, ...more });
  const btn = (text: string, press: () => void, quiet?: boolean) => (
    <Pressable onPress={press} accessibilityRole="button" style={[s.go, { paddingHorizontal: 32 * k, paddingVertical: 13 * k }, quiet && s.quiet]}><Text style={x(23, { color: '#fff' })}>{text}</Text></Pressable>
  );
  return (
    <View style={[s.fill, { padding: 28 * k }]}>
      <View style={[s.row, { justifyContent: 'space-between', marginBottom: 12 * k }]}>
        <Text style={x(20, { color: C.mute })}>{title}</Text>
        <Pressable onPress={close} accessibilityRole="button" style={s.exit}><Text style={x(17, { color: C.mute })}>Close</Text></Pressable>
      </View>
      <ScrollView style={{ flex: 1 }}>
        <Text style={x(34)} accessibilityRole="header">{q.stem}</Text>
        {q.strip && <View style={{ width: '100%', maxWidth: 1150 * k, alignSelf: 'center' }}>{shown ? <Tracing xml={q.strip} /> : <Monitor key={i} xml={q.strip} />}</View>}
        {hints && !shown && q.choices.map(c => <Text key={c} style={x(27, { fontWeight: '500', marginTop: 10 * k })}>{c}</Text>)}
        {shown && <>
          <Text style={x(40, { color: C.ok, fontWeight: '800', marginTop: 10 * k })}>{q.choices[q.answer]}</Text>
          <Text style={x(23, { fontWeight: '500', marginTop: 6 * k })}>{q.rationale}</Text>
        </>}
      </ScrollView>
      <View style={[s.row, { gap: 12 * k, justifyContent: 'flex-end', paddingTop: 12 * k }]}>
        {!shown && !hints && btn('Show choices', () => setHints(true), true)}
        {shown ? btn('Next', () => { setI(i + 1); setHints(false); setShown(false); }) : btn('Show answer', () => setShown(true))}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1, backgroundColor: C.bg },
  row: { flexDirection: 'row', alignItems: 'center' },
  exit: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'flex-end' },
  go: { backgroundColor: C.blue, borderRadius: 12 },
  quiet: { backgroundColor: C.panel2 },
});
