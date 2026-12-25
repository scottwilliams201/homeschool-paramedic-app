import React, { useState, useEffect } from 'react';
import { View, Text, TextInput, Pressable, StyleSheet } from 'react-native';
import { C, AREAS, SHORT } from '../theme';
import { Screen, H1, H2, T, Btn, Card } from '../ui';
import { TOPICS } from '../bank';
import { useStore } from '../store';
import { sendRequest } from '../requests';
import { useAccount } from '../account';
import { say } from '../dialog';

export const OTHER = 'Something else';

export function Request({ preset }: { preset?: string }) {
  const { reqs, addReq, videos } = useStore();
  const { sendMessage } = useAccount();
  const [topic, setTopic] = useState(preset || '');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => { if (preset) setTopic(preset); }, [preset]);

  const send = async () => {
    if (!topic) { say('Pick a topic first.'); return; }
    if (topic === OTHER && !note.trim()) { say('Describe the topic in the box first.'); return; }
    setBusy(true);
    const how = sendMessage('request', topic, note.trim()) ? 'sent' : await sendRequest(topic, note.trim());
    setBusy(false);
    if (how === 'failed') { say('Could not send', 'Please try again, or email us from the Settings tab.'); return; }
    addReq(topic === OTHER ? `${OTHER}: ${note.trim().slice(0, 60)}` : topic, note.trim());
    setNote('');
    if (how === 'sent') say('Request sent', 'Thanks. Videos are made for the topics students ask for most.');
  };

  return (
    <Screen>
      <H1>Request a topic</H1>
      <T mute>Tell your instructor what to explain next. Videos are made for the topics students ask for most.</T>
      <Card>
        <H2>Topic</H2>
        <T small mute>{topic ? `Selected: ${topic}` : 'Tap an area, then a topic.'}</T>
        {AREAS.map(a => (
          <View key={a}>
            <Pressable onPress={() => setOpen(open === a ? null : a)} style={s.area} accessibilityRole="button" accessibilityState={{ expanded: open === a }}>
              <Text style={s.areaT}>{open === a ? '▾' : '▸'}  {SHORT[a]}</Text>
            </Pressable>
            {open === a && TOPICS.filter(t => t.area === a).map(t => (
              <Pressable key={t.name} onPress={() => setTopic(t.name)} style={[s.opt, topic === t.name && s.on]} accessibilityRole="radio" accessibilityState={{ checked: topic === t.name }}>
                <Text style={s.optT}>{t.name}</Text>
              </Pressable>
            ))}
          </View>
        ))}
        <Pressable onPress={() => setTopic(OTHER)} style={[s.opt, topic === OTHER && s.on]} accessibilityRole="radio" accessibilityState={{ checked: topic === OTHER }}>
          <Text style={s.optT}>{OTHER} (describe below)</Text>
        </Pressable>
        <Text style={s.label}>What’s confusing you? (optional)</Text>
        <TextInput value={note} onChangeText={setNote} maxLength={500} multiline placeholder="e.g. I can't tell second-degree type I from type II on a strip"
          placeholderTextColor={C.mute} style={s.input} />
        <Btn title={busy ? 'Sending…' : 'Send request'} disabled={busy} onPress={send} style={{ marginTop: 12 }} />
      </Card>
      <Card>
        <H2>Your requests</H2>
        {Object.keys(reqs).length ? Object.entries(reqs).map(([k, r]) => (
          <View key={k} style={s.req}>
            <Text style={s.optT}>{k}</Text>
            <T small mute>{videos[k] ? 'Video ready' : 'Requested'}{r.note ? ` · ${r.note}` : ''}</T>
          </View>
        )) : <T mute>No requests yet.</T>}
      </Card>
    </Screen>
  );
}
const s = StyleSheet.create({
  area: { minHeight: 46, justifyContent: 'center', borderTopWidth: 1, borderTopColor: C.line },
  areaT: { color: C.ink, fontWeight: '700', fontSize: 16 },
  opt: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 8, marginVertical: 2, borderWidth: 1, borderColor: 'transparent' },
  on: { borderColor: C.blue, backgroundColor: C.blue + '22' },
  optT: { color: C.ink, fontSize: 16 },
  label: { color: C.ink, fontWeight: '700', marginTop: 16, marginBottom: 6 },
  input: { minHeight: 90, borderWidth: 2, borderColor: C.line, borderRadius: 8, padding: 10, color: C.ink, fontSize: 16, textAlignVertical: 'top' },
  req: { paddingVertical: 8, borderTopWidth: 1, borderTopColor: C.line },
});
