import React from 'react';
import { View, StyleSheet } from 'react-native';
import { C, SHORT } from './theme';
import { Bar, Btn, T } from './ui';
import { useStore } from './store';
import { Game } from './games/engine';
import { areaProgress, reviewGame } from './games/review';

// The review game at the foot of each area in the topic list: progress toward unlocking it, then a way in.
export function ReviewCard({ area, openGame }: { area: string; openGame: (g: Game) => void }) {
  const { log, bests } = useStore();
  const g = reviewGame(area);
  if (!g) return null;
  const locked = g.locked?.(log), p = areaProgress(log, area);
  return (
    <View style={s.box}>
      <T style={{ fontWeight: '700' }}>{SHORT[area]} review game</T>
      {locked ? <>
        <T small mute style={{ marginBottom: 8 }}>{locked}.</T>
        <Bar value={p.answered / p.needed} h={6} />
      </> : <>
        <T small mute>{bests[g.id] ? `Your best is ${bests[g.id].toLocaleString()}. Think you can beat it?` : g.pitch}</T>
        <Btn title={`Play ${g.title}`} onPress={() => openGame(g)} style={{ marginTop: 10 }} />
      </>}
    </View>
  );
}
const s = StyleSheet.create({ box: { marginTop: 10, padding: 14, borderRadius: 10, backgroundColor: C.panel2 } });
