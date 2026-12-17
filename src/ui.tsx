import React from 'react';
import { View, Text, Pressable, StyleSheet, ScrollView, ViewStyle, TextStyle, StyleProp } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C } from './theme';
import { Status } from './model';

export function Screen({ children, scroll = true }: { children: React.ReactNode; scroll?: boolean }) {
  const ins = useSafeAreaInsets();
  const pad = { paddingTop: ins.top + 12, paddingHorizontal: 18, paddingBottom: 28 };
  return scroll
    ? <ScrollView style={s.fill} contentContainerStyle={pad} keyboardShouldPersistTaps="handled">{children}</ScrollView>
    : <View style={[s.fill, pad]}>{children}</View>;
}
export const H1 = ({ children, style }: { children: React.ReactNode; style?: StyleProp<TextStyle> }) => <Text style={[s.h1, style]} accessibilityRole="header">{children}</Text>;
export const H2 = ({ children, style }: { children: React.ReactNode; style?: StyleProp<TextStyle> }) => <Text style={[s.h2, style]} accessibilityRole="header">{children}</Text>;
export const T = ({ children, style, mute, small }: { children: React.ReactNode; style?: StyleProp<TextStyle>; mute?: boolean; small?: boolean }) =>
  <Text style={[s.t, mute && { color: C.mute }, small && { fontSize: 14 }, style]}>{children}</Text>;

export function Btn({ title, onPress, kind = 'pri', disabled, style }: { title: string; onPress: () => void; kind?: 'pri' | 'sec' | 'link'; disabled?: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityState={{ disabled }}
      style={({ pressed }) => [kind === 'link' ? s.link : s.btn, kind === 'pri' && s.pri, kind === 'sec' && s.sec, (pressed || disabled) && { opacity: 0.6 }, style]}>
      <Text style={[s.btnT, kind === 'link' && { color: C.blue2, fontWeight: '600' }]}>{title}</Text>
    </Pressable>
  );
}
export const Card = ({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) => <View style={[s.card, style]}>{children}</View>;

export const LBL: Record<Status, string> = { new: 'Untested', weak: 'Needs work', dev: 'Developing', strong: 'Strong' };
export const CLR: Record<Status, string> = { new: C.line, weak: C.bad, dev: C.warn, strong: C.ok };
export function Pill({ text, color = C.line, fg }: { text: string; color?: string; fg?: string }) {
  return <View style={[s.pill, { backgroundColor: color + '33' }]}><Text style={{ color: fg || (color === C.line ? C.mute : color), fontSize: 13, fontWeight: '600' }}>{text}</Text></View>;
}
export function Bar({ value, color = C.blue, h = 8 }: { value: number; color?: string; h?: number }) {
  return <View style={{ height: h, backgroundColor: C.line, borderRadius: h / 2, overflow: 'hidden' }}>
    <View style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%`, height: '100%', backgroundColor: color, borderRadius: h / 2 }} /></View>;
}
export const Row = ({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) => <View style={[s.row, style]}>{children}</View>;
export const pct = (m: number | null) => m == null ? '–' : Math.round(m * 100) + '%';

const s = StyleSheet.create({
  fill: { flex: 1, backgroundColor: C.bg },
  h1: { color: C.ink, fontSize: 30, fontWeight: '800', marginBottom: 8 },
  h2: { color: C.ink, fontSize: 21, fontWeight: '700', marginBottom: 6 },
  t: { color: C.ink, fontSize: 16, lineHeight: 23 },
  btn: { minHeight: 48, borderRadius: 10, paddingHorizontal: 18, justifyContent: 'center', alignItems: 'center', borderWidth: 2, borderColor: 'transparent' },
  pri: { backgroundColor: C.blue },
  sec: { borderColor: C.line, backgroundColor: 'transparent' },
  link: { minHeight: 44, justifyContent: 'center' },
  btnT: { color: '#fff', fontSize: 16, fontWeight: '700' },
  card: { backgroundColor: C.panel, borderRadius: 14, padding: 16, marginTop: 14, borderWidth: 1, borderColor: C.line },
  pill: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 99, alignSelf: 'flex-start' },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10 },
});
