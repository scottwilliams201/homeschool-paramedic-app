// A rhythm strip running in real time on a cardiac monitor: six seconds across the screen, then the beam starts over
// from the left and writes over the old trace. It plays the points of the approved strip, unchanged. Because one trip
// across is exactly one strip, a repeat never adds a beat or a pause that isn't in the original.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Path, Polyline } from 'react-native-svg';
import { C } from './theme';
import { T } from './ui';

const SIX = 6000;                   // ms for one trip: 25 mm/s, the same speed as the printed strip
const BG = '#05080a', TRACE = '#3df08a', GRID = 'rgba(61,240,138,0.16)';
const LIFT = 12;                    // moves the trace up a little so the deepest V-fib waves stay on the screen
const native = Platform.OS !== 'web';

export const rowsFor = (win: number) => win < 700 ? 2 : 1;   // on a phone, two rows keep the P waves big enough to read

export function Monitor({ xml }: { xml: string }) {
  const { width: win } = useWindowDimensions();
  const [w, setW] = useState(0);
  const [full, setFull] = useState(false);       // the first trip fills an empty screen; later ones write over the last
  const beam = useRef(new Animated.Value(0)).current;
  const { W, H, line, pts } = useMemo(() => {
    const [, vw, vh] = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(xml)!.map(Number);
    const line = /<polyline[^>]* points="([^"]+)"/.exec(xml)![1];
    return { W: vw, H: vh, line, pts: line.split(' ').map(p => p.split(',').map(Number)) };
  }, [xml]);
  useEffect(() => {
    let gone = false;
    const trip = () => Animated.timing(beam, { toValue: 1, duration: SIX, easing: Easing.linear, useNativeDriver: native });
    AccessibilityInfo.isReduceMotionEnabled().catch(() => false).then(still => {
      if (gone) return;
      if (still) { beam.setValue(1); setFull(true); return; }
      trip().start(({ finished }) => { if (finished && !gone) { setFull(true); Animated.loop(trip()).start(); } });
    });
    return () => { gone = true; beam.stopAnimation(); };
  }, [beam]);

  const rows = rowsFor(win), part = W / rows, k = w / part, h = H * k;
  const moves = useMemo(() => Array.from({ length: rows }, (_, r) => {
    const mine = pts.filter(([x]) => x >= r * part && x <= (r + 1) * part);
    return {
      x: beam.interpolate({ inputRange: [0, 1], outputRange: [-r * w, (rows - r) * w] }),
      cover: beam.interpolate({ inputRange: [r / rows, (r + 1) / rows], outputRange: [0, w], extrapolate: 'clamp' }),
      y: beam.interpolate({ inputRange: mine.map(p => p[0] / W), outputRange: mine.map(p => (p[1] - LIFT) * k), extrapolate: 'clamp' }),
    };
  }), [beam, pts, rows, part, W, w, k]);
  const grid = useMemo(() => {                   // big boxes only: 0.2 seconds by 0.5 mV
    const box = W / 30; let d = '';
    for (let x = box; x < part - 1; x += box) d += `M${x} 0V${H}`;
    for (let y = box; y < H - 1; y += box) d += `M0 ${y}H${part}`;
    return d;
  }, [W, H, part]);
  const dot = Math.max(5, 7 * k);

  return (
    <View style={{ marginVertical: 10 }} accessible accessibilityRole="image" accessibilityLabel="EKG running on a monitor, lead II">
      <View style={s.screen} onLayout={e => setW(Math.floor(e.nativeEvent.layout.width))}>
        {w > 0 && moves.map((m, r) => (
          <View key={r} style={[{ overflow: 'hidden', width: w, height: h }, r > 0 && s.second]}>
            <Svg width={w} height={h} viewBox={`${r * part} ${LIFT} ${part} ${H}`}>
              <Polyline points={line} fill="none" stroke={TRACE} strokeWidth={2.2} strokeLinejoin="round" />
            </Svg>
            <Animated.View style={[s.cover, { width: full ? W / 18 * k : w, transform: [{ translateX: full ? m.x : m.cover }] }]} />
            <Svg style={StyleSheet.absoluteFill} width={w} height={h} viewBox={`0 0 ${part} ${H}`}><Path d={grid} stroke={GRID} strokeWidth={1} /></Svg>
            <Animated.View style={{ position: 'absolute', left: -dot / 2, top: -dot / 2, width: dot, height: dot, borderRadius: dot, backgroundColor: '#d8ffe8', transform: [{ translateX: m.x }, { translateY: m.y }] }} />
          </View>
        ))}
        {w > 0 && <Text style={s.lead}>II</Text>}
      </View>
      {rows > 1 && <T small mute style={{ marginTop: 4 }}>The trace runs across the top, then the bottom.</T>}
    </View>
  );
}

const s = StyleSheet.create({
  screen: { borderRadius: 8, overflow: 'hidden', backgroundColor: BG },
  second: { borderTopWidth: 3, borderTopColor: C.bg },
  cover: { position: 'absolute', top: 0, bottom: 0, left: 0, backgroundColor: BG },
  lead: { position: 'absolute', left: 8, top: 5, color: TRACE, fontSize: 13, fontWeight: '700' },
});
