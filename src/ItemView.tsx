// Answer area for one exam-format item. Handles every item type; the parent keeps the answer state.
import React, { useState } from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { C } from './theme';
import { T, Btn } from './ui';
import { Question, ECG } from './bank';

export interface Answer { sel: number[]; ord: number[] | null }
const L = 'ABCDEFGH';

export function blankAnswer(q: Question): Answer {
  if (q.type === 'order') return { sel: [], ord: q.choices.map((_, k) => k) };
  if (q.type === 'dragdrop') return { sel: q.slots!.map(() => -1), ord: null };
  if (q.type === 'matrix') return { sel: q.rows!.map(() => -1), ord: null };
  return { sel: [], ord: null };
}
export function isComplete(q: Question, a: Answer): boolean {
  if (q.type === 'order') return true;
  if (q.type === 'dragdrop' || q.type === 'matrix') return a.sel.every(x => x >= 0);
  return a.sel.length > 0;
}
export const typeHint: Record<string, string> = {
  multi: 'Select all that apply', order: 'Put in order', ecg: 'Strip', dragdrop: 'Drag and drop', matrix: 'Options box', single: 'Choose one',
};

// Draws an ECG, 12-lead or capnography image at its own proportions; wide strips scroll sideways.
export function Strip({ id }: { id?: string }) {
  if (!id || !ECG[id]) return null;
  const vb = /viewBox="\s*[\d.]+\s+[\d.]+\s+([\d.]+)\s+([\d.]+)/.exec(ECG[id]);
  const ratio = vb ? +vb[2] / +vb[1] : 0.2;
  const width = ratio > 0.3 ? 900 : 780; // 12-leads get a little more room
  return (
    <ScrollView horizontal style={s.strip} accessibilityLabel={ratio > 0.3 ? '12-lead ECG' : 'Monitor strip'}>
      <SvgXml xml={ECG[id]} width={width} height={Math.round(width * ratio)} />
    </ScrollView>
  );
}

export function ItemView({ q, a, set }: { q: Question; a: Answer; set: (a: Answer) => void }) {
  const [held, setHeld] = useState<number | null>(null); // dragdrop: option picked up, waiting for a slot

  if (q.type === 'order' && a.ord) {
    const move = (p: number, d: number) => { const n = [...a.ord!]; [n[p], n[p + d]] = [n[p + d], n[p]]; set({ ...a, ord: n }); };
    return (
      <View>
        <T small mute>Use the arrows to move each step. Top is first.</T>
        {a.ord.map((ci, p) => (
          <View key={ci} style={s.ord}>
            <Text style={s.num}>{p + 1}</Text>
            <Text style={[s.txt, { flex: 1 }]}>{q.choices[ci]}</Text>
            <Btn kind="sec" title="▲" onPress={() => move(p, -1)} disabled={p === 0} style={s.mv} />
            <Btn kind="sec" title="▼" onPress={() => move(p, 1)} disabled={p === a.ord!.length - 1} style={s.mv} />
          </View>
        ))}
      </View>
    );
  }

  if (q.type === 'dragdrop') {
    const used = new Set(a.sel.filter(x => x >= 0));
    const groups = [...new Set(q.options!.map(o => o.group || ''))];
    const place = (slot: number) => {
      const sel = [...a.sel];
      if (held == null) { sel[slot] = -1; set({ ...a, sel }); return; }
      for (let k = 0; k < sel.length; k++) if (sel[k] === held) sel[k] = -1;
      sel[slot] = held; setHeld(null); set({ ...a, sel });
    };
    return (
      <View>
        <T small mute>Tap an option, then tap a box in the Answer Area. Tap a filled box to empty it.</T>
        {groups.map(g => (
          <View key={g} style={{ marginTop: 8 }}>
            {!!g && <Text style={s.group}>{g}</Text>}
            <View style={s.chips}>
              {q.options!.map((o, k) => (o.group || '') !== g ? null : (
                <Pressable key={k} onPress={() => setHeld(held === k ? null : k)} disabled={used.has(k)}
                  accessibilityRole="button" accessibilityState={{ selected: held === k, disabled: used.has(k) }}
                  style={[s.chip, held === k && s.chipOn, used.has(k) && { opacity: 0.35 }]}>
                  <Text style={s.txt}>{o.text}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        ))}
        <Text style={[s.group, { marginTop: 14 }]}>Answer Area</Text>
        {q.slots!.map((sl, k) => (
          <Pressable key={k} onPress={() => place(k)} accessibilityRole="button" accessibilityLabel={`${sl.label}: ${a.sel[k] >= 0 ? q.options![a.sel[k]].text : 'empty'}`}
            style={[s.slot, held != null && { borderColor: C.blue2 }]}>
            <Text style={s.slotL}>{sl.label}</Text>
            <Text style={[s.txt, a.sel[k] < 0 && { color: C.mute }]}>{a.sel[k] >= 0 ? q.options![a.sel[k]].text : held != null ? 'Tap to place here' : 'Empty'}</Text>
          </Pressable>
        ))}
      </View>
    );
  }

  if (q.type === 'matrix') {
    return (
      <View>
        <T small mute>Choose one option for each row.</T>
        {q.rows!.map((r, k) => (
          <View key={k} style={s.mrow}>
            <Text style={[s.txt, { marginBottom: 8 }]}>{r}</Text>
            <View style={s.chips}>
              {q.columns!.map((c, j) => (
                <Pressable key={j} onPress={() => { const sel = [...a.sel]; sel[k] = j; set({ ...a, sel }); }}
                  accessibilityRole="radio" accessibilityState={{ checked: a.sel[k] === j }}
                  style={[s.chip, a.sel[k] === j && s.chipOn]}>
                  <Text style={s.txt}>{c}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        ))}
      </View>
    );
  }

  const multi = q.type === 'multi';
  return (
    <View>
      {q.choices.map((c, k) => {
        const on = a.sel.includes(k);
        return (
          <Pressable key={k} onPress={() => set({ ...a, sel: multi ? (on ? a.sel.filter(x => x !== k) : [...a.sel, k]) : [k] })}
            accessibilityRole={multi ? 'checkbox' : 'radio'} accessibilityState={{ checked: on }}
            style={[s.choice, on && s.chipOn]}>
            <View style={[s.mark, !multi && { borderRadius: 12 }]}><Text style={{ color: C.blue2, fontWeight: '800' }}>{on ? (multi ? '✓' : '●') : ''}</Text></View>
            <Text style={[s.txt, { flex: 1 }]}>{L[k]}. {c}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// Plain-text versions of an answer, for the review after a case.
export function describe(q: Question, sel: number[], ord: number[] | null): string[] {
  switch (q.type) {
    case 'order': return (ord || []).map((ci, n) => `${n + 1}. ${q.choices[ci]}`);
    case 'dragdrop': return q.slots!.map((sl, k) => `${sl.label}: ${sel[k] >= 0 ? q.options![sel[k]].text : '(empty)'}`);
    case 'matrix': return q.rows!.map((r, k) => `${r}: ${sel[k] >= 0 ? q.columns![sel[k]] : '(none)'}`);
    default: return sel.length ? [...sel].sort().map(k => q.choices[k]) : ['(no answer)'];
  }
}
export function key(q: Question): { sel: number[]; ord: number[] | null } {
  switch (q.type) {
    case 'order': return { sel: [], ord: q.answerOrder! };
    case 'dragdrop': return { sel: q.slots!.map(sl => sl.answer), ord: null };
    case 'matrix': return { sel: q.answers!, ord: null };
    case 'multi': return { sel: q.answers!, ord: null };
    default: return { sel: [q.answer!], ord: null };
  }
}

const s = StyleSheet.create({
  strip: { marginVertical: 10, borderRadius: 8, borderWidth: 1, borderColor: C.line, backgroundColor: '#fff7f7' },
  txt: { color: C.ink, fontSize: 16, lineHeight: 22 },
  choice: { flexDirection: 'row', alignItems: 'center', borderWidth: 2, borderColor: C.line, borderRadius: 10, padding: 12, marginVertical: 5, minHeight: 52 },
  mark: { width: 24, height: 24, borderWidth: 2, borderColor: C.mute, borderRadius: 5, marginRight: 10, alignItems: 'center', justifyContent: 'center' },
  ord: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 2, borderColor: C.line, borderRadius: 10, padding: 8, marginVertical: 5 },
  num: { color: C.blue2, fontSize: 20, fontWeight: '800', width: 24, textAlign: 'center' },
  mv: { minHeight: 44, paddingHorizontal: 12 },
  group: { color: C.silver, fontWeight: '700', fontSize: 14, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 44, paddingHorizontal: 14, paddingVertical: 8, justifyContent: 'center', borderRadius: 10, borderWidth: 2, borderColor: C.line, backgroundColor: C.panel2 },
  chipOn: { borderColor: C.blue, backgroundColor: C.blue + '2a' },
  slot: { minHeight: 56, borderWidth: 2, borderStyle: 'dashed', borderColor: C.line, borderRadius: 10, padding: 10, marginVertical: 5 },
  slotL: { color: C.mute, fontSize: 13, fontWeight: '700', marginBottom: 2 },
  mrow: { paddingVertical: 10, borderTopWidth: 1, borderTopColor: C.line },
});
