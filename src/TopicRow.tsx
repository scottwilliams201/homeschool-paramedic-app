import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { C } from './theme';
import { Bar, Btn, CLR, LBL, Pill, Row, pct } from './ui';
import { topicStat } from './model';
import { useStore } from './store';

export interface Nav { drill: (topic: string) => void; request: (topic: string) => void; needPro: () => boolean }

export function TopicRow({ name, nav, first }: { name: string; nav: Nav; first?: boolean }) {
  const { log, videos, reqs } = useStore();
  const t = topicStat(log, name);
  const v = videos[name];
  return (
    <View style={[s.row, !first && s.border]}>
      <Row style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
        <View style={{ flex: 1 }}>
          <Text style={s.name}>{name}</Text>
          {t.a > 0 && <Text style={s.meta}>{pct(t.m)} · {t.a} answered</Text>}
        </View>
        <Pill text={LBL[t.st]} color={CLR[t.st]} />
      </Row>
      <View style={{ marginTop: 8 }}><Bar value={t.a ? t.m : 0} color={CLR[t.st]} h={6} /></View>
      <Row style={{ gap: 18 }}>
        <Btn kind="link" title="Drill this topic" onPress={() => nav.drill(name)} />
        {v ? <Btn kind="link" title="Watch the video" onPress={() => { if (nav.needPro()) WebBrowser.openBrowserAsync(v.url); }} />
          : reqs[name] ? <Text style={s.meta}>Video requested</Text>
          : <Btn kind="link" title="Request a video" onPress={() => nav.request(name)} />}
      </Row>
    </View>
  );
}
const s = StyleSheet.create({
  row: { paddingVertical: 10 },
  border: { borderTopWidth: 1, borderTopColor: C.line },
  name: { color: C.ink, fontSize: 16, fontWeight: '700' },
  meta: { color: C.mute, fontSize: 14 },
});
