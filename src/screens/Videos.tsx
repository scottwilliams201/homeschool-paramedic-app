import React, { useMemo } from 'react';
import { View, Text } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { C, SHORT } from '../theme';
import { Screen, H1, T, Btn, Card, Pill, Row, CLR, LBL } from '../ui';
import { TOPICS } from '../bank';
import { topicStat } from '../model';
import { useStore } from '../store';
import { Nav } from '../TopicRow';

export function Videos({ nav, openRequest }: { nav: Nav; openRequest: () => void }) {
  const { log, videos, reqs } = useStore();
  const list = useMemo(() => TOPICS.map(t => ({ ...t, ...topicStat(log, t.name) }))
    .sort((a, b) => Number(!!videos[b.name]) - Number(!!videos[a.name]) || (a.a ? a.m : 0.7) - (b.a ? b.m : 0.7)), [log, videos]);
  const have = list.filter(t => videos[t.name]).length;
  return (
    <Screen>
      <H1>Instructor videos</H1>
      <Btn kind="sec" title="Request a topic" onPress={openRequest} style={{ marginVertical: 10 }} />
      <T mute>{have ? `${have} topics have a video so far. Your weakest topics are listed first.` : 'Videos are on the way. Request the topics you want explained first; the most requested get made first.'}</T>
      {list.map(t => {
        const v = videos[t.name];
        return (
          <Card key={t.name}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Text style={{ color: C.mute, fontSize: 14 }}>{SHORT[t.area]}</Text>
              <Pill text={LBL[t.st]} color={CLR[t.st]} />
            </Row>
            <Text style={{ color: C.ink, fontSize: 18, fontWeight: '700', marginVertical: 8 }}>{v?.title || t.name}</Text>
            <View>
              {v ? <Btn title="Watch video" onPress={() => { if (nav.needPro()) WebBrowser.openBrowserAsync(v.url); }} />
                : reqs[t.name] ? <T mute>Coming soon · you requested this</T>
                : <Btn kind="sec" title="Request this video" onPress={() => nav.request(t.name)} />}
            </View>
          </Card>
        );
      })}
    </Screen>
  );
}
