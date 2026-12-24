// Plays any timed game: ten questions against the clock, then the high score board.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useFonts } from 'expo-font';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SvgXml } from 'react-native-svg';
import { C } from '../theme';
import { Btn, Card, H1, H2, Row, Screen, T } from '../ui';
import { Board, cityOk, deal, Game, GameQ, Hit, ordinal, Player, points, SECONDS, STATES, tally } from '../games/engine';
import { newId, useStore } from '../store';
import { useAccount } from '../account';
import { confirm } from '../dialog';
import { Chip } from './Home';

const L = 'ABCD';
export const PIXEL = 'PressStart2P';       // the arcade lettering on the high score board
const native = Platform.OS !== 'web';
const n = (x: number) => x.toLocaleString();

export function GameScreen({ game, close, signIn }: { game: Game; close: () => void; signIn: () => void }) {
  useFonts({ [PIXEL]: require('@expo-google-fonts/press-start-2p/400Regular/PressStart2P_400Regular.ttf') });
  const { bests, recordRound } = useStore();
  const best = bests[game.id] || 0;
  const [deck, setDeck] = useState<GameQ[] | null>(null);
  const [end, setEnd] = useState<{ deck: GameQ[]; hits: Hit[]; before: number } | null>(null);
  const play = () => { setEnd(null); setDeck(deal(game)); };

  if (deck) return <Round deck={deck} quit={() => setDeck(null)} done={hits => {
    setEnd({ deck, hits, before: best });
    recordRound({ id: newId(), game: game.id, at: Date.now(), hits }, tally(hits).total);
    setDeck(null);
  }} />;

  const t = end && tally(end.hits);
  const missed = end ? end.deck.filter((_, k) => !end.hits[k][0]) : [];
  return (
    <Screen key={end ? 'end' : 'start'}>
      <Btn kind="link" title="← Back" onPress={close} style={{ alignSelf: 'flex-start' }} />
      {end && t ? <>
        <T mute>{t.total > end.before ? (end.before ? 'New personal best!' : 'First score on the books!') : `Your best is ${n(end.before)}`}</T>
        <Text style={s.score} accessibilityRole="header">{n(t.total)}</Text>
        <T>{t.correct} of {end.deck.length} right{t.best > 1 ? `, with ${t.best} in a row` : ''}.</T>
        <Btn title="Play again" onPress={play} style={{ marginTop: 16 }} />
      </> : <>
        <H1>{game.title}</H1>
        <T>{game.intro}</T>
        <T mute style={{ marginTop: 8 }}>Faster right answers score more, and each one in a row adds a bonus.</T>
        {best > 0 && <T style={{ marginTop: 12, fontWeight: '700' }}>Your best: {n(best)}</T>}
        <Btn title="Start" onPress={play} style={{ marginTop: 16 }} />
      </>}
      <Scores game={game.id} signIn={signIn} />
      {missed.length > 0 && (
        <Card>
          <H2>Look at these again</H2>
          {missed.map(q => (
            <View key={q.id} style={s.miss}>
              <T mute small>{q.stem}</T>
              {q.strip && <Tracing xml={q.strip} />}
              <T style={{ fontWeight: '700' }}>{q.choices[q.answer]}</T>
              <T small mute>{q.rationale}</T>
            </View>
          ))}
        </Card>
      )}
      <T small mute style={{ marginTop: 14 }}>Game answers don’t change your topic scores.</T>
    </Screen>
  );
}

function Round({ deck, done, quit }: { deck: GameQ[]; done: (h: Hit[]) => void; quit: () => void }) {
  const [i, setI] = useState(-1);                 // -1 while counting down
  const [count, setCount] = useState(3);
  const [hits, setHits] = useState<Hit[]>([]);
  const [picked, setPicked] = useState<number | null>(null);   // -1: ran out of time
  const [left, setLeft] = useState(SECONDS);
  const ins = useSafeAreaInsets();
  const began = useRef(0);
  const q = i >= 0 ? deck[i] : null;

  const answer = useCallback((k: number) => {
    const ms = Math.min(SECONDS * 1000, Math.max(0, Date.now() - began.current));
    setPicked(p => p ?? k);
    setHits(h => h.length > i ? h : [...h, [k === deck[i].answer ? 1 : 0, ms]]);   // the first answer is the one that counts
  }, [deck, i]);

  useEffect(() => {
    if (i >= 0) return;
    const t = setTimeout(() => { if (count > 1) setCount(count - 1); else { began.current = Date.now(); setI(0); } }, 700);
    return () => clearTimeout(t);
  }, [i, count]);
  useEffect(() => {
    if (i < 0 || picked != null) return;
    const t = setInterval(() => {
      const sec = SECONDS - (Date.now() - began.current) / 1000;
      if (sec <= 0) { setLeft(0); answer(-1); } else setLeft(Math.ceil(sec));
    }, 100);
    return () => clearInterval(t);
  }, [i, picked, answer]);

  if (!q) return <View style={s.count}><T mute>Get ready</T><Text style={s.big} accessibilityLiveRegion="polite">{count}</Text></View>;

  const t = tally(hits), shown = picked != null && hits.length > i;
  const right = shown && !!hits[i][0];
  const won = right ? points(true, hits[i][1], t.streak) : 0;
  const next = () => {
    if (i + 1 === deck.length) return done(hits);
    began.current = Date.now(); setLeft(SECONDS); setPicked(null); setI(i + 1);
  };
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
    <Screen key={i}>
      <Row style={{ justifyContent: 'space-between' }}>
        <T mute>{i + 1} of {deck.length}</T>
        <Text style={s.running} accessibilityLabel={`Score ${t.total}`}>{n(t.total)}</Text>
        <Pressable onPress={() => confirm('Leave this round?', 'It won’t be scored.', 'Leave', quit)} accessibilityRole="button" style={s.quit}><T mute>Quit</T></Pressable>
      </Row>
      <Row style={{ flexWrap: 'nowrap', marginVertical: 8 }}>
        <View style={{ flex: 1 }}><Clock key={i} stopped={shown} low={left <= 5} /></View>
        <Text style={[s.sec, left <= 5 && !shown && { color: C.warn }]}>{left}</Text>
      </Row>
      <Text style={s.stem} accessibilityRole="header">{q.stem}</Text>
      {q.strip && <Tracing xml={q.strip} sweep />}
      {q.choices.map((c, k) => {
        const good = shown && k === q.answer, bad = shown && k === picked && !good;
        return (
          <Pressable key={k} onPress={() => answer(k)} disabled={shown} accessibilityRole="button"
            accessibilityLabel={`${L[k]}. ${c}${good ? ', correct answer' : bad ? ', your answer, wrong' : ''}`}
            style={({ pressed }) => [s.choice, pressed && { borderColor: C.blue2 }, good && s.good, bad && s.bad, shown && !good && !bad && { opacity: 0.45 }]}>
            <View style={[s.letter, good && { backgroundColor: C.ok }, bad && { backgroundColor: C.bad }]}>
              <Text style={[s.letterT, (good || bad) && { color: C.bg }]}>{good ? '✓' : bad ? '✗' : L[k]}</Text>
            </View>
            <Text style={s.choiceT}>{c}</Text>
          </Pressable>
        );
      })}
    </Screen>
      {shown && (
        <View accessibilityLiveRegion="polite" style={[s.foot, { paddingBottom: Math.max(ins.bottom, 14) }]}>
          <Text style={[s.verdict, { color: right ? C.ok : C.bad }]}>
            {right ? `+${n(won)}${t.streak > 1 ? `   ${t.streak} in a row` : ''}` : picked === -1 ? 'Time’s up' : 'Not this time'}
          </Text>
          <T mute>{q.rationale}</T>
          <Btn title={i + 1 === deck.length ? 'See your score' : 'Next'} onPress={next} style={{ marginTop: 10 }} />
        </View>
      )}
    </View>
  );
}

function Clock({ stopped, low }: { stopped: boolean; low: boolean }) {
  const v = useRef(new Animated.Value(1)).current;
  useEffect(() => { Animated.timing(v, { toValue: 0, duration: SECONDS * 1000, easing: Easing.linear, useNativeDriver: false }).start(); }, [v]);
  useEffect(() => { if (stopped) v.stopAnimation(); }, [stopped, v]);
  return <View style={s.clock}><Animated.View style={{ height: '100%', borderRadius: 5, backgroundColor: low ? C.warn : C.blue, width: v.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }} /></View>;
}

// A six-second strip. On a phone it is split into two rows so the P waves stay big enough to read without scrolling.
// With sweep, it draws in from the left like a monitor.
export function Tracing({ xml, sweep }: { xml: string; sweep?: boolean }) {
  const { width: win } = useWindowDimensions();
  const [w, setW] = useState(0);
  const reveal = useRef(new Animated.Value(sweep ? 0 : 1)).current;
  useEffect(() => {
    if (!sweep) return;
    let gone = false;
    AccessibilityInfo.isReduceMotionEnabled().catch(() => false).then(off => {
      if (gone) return;
      if (off) reveal.setValue(1);
      else Animated.timing(reveal, { toValue: 1, duration: 900, easing: Easing.linear, useNativeDriver: native }).start();
    });
    return () => { gone = true; };
  }, [sweep, reveal]);
  const [, W, H] = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(xml)!.map(Number);
  const rows = win < 700 ? 2 : 1, part = W / rows;
  return (
    <View style={{ marginVertical: 10 }} accessible accessibilityRole="image" accessibilityLabel="Six-second EKG strip, lead II">
      <View style={s.strip} onLayout={e => setW(Math.floor(e.nativeEvent.layout.width))}>
        {w > 0 && Array.from({ length: rows }, (_, r) => (
          <View key={r} style={[{ overflow: 'hidden', width: w, height: w * H / part }, r > 0 && s.second]}>
            <SvgXml xml={xml.replace(/viewBox="[^"]+"/, `viewBox="${r * part} 0 ${part} ${H}"`)} width={w} height={w * H / part} />
            {sweep && <Animated.View style={[s.cover, { width: w, transform: [{ translateX: reveal.interpolate({ inputRange: [r / rows, (r + 1) / rows], outputRange: [0, w], extrapolate: 'clamp' }) }] }]} />}
          </View>
        ))}
      </View>
      {rows > 1 && <T small mute style={{ marginTop: 4 }}>One 6-second strip, split into two rows.</T>}
    </View>
  );
}

function Scores({ game, signIn }: { game: string; signIn: () => void }) {
  const { enabled, user, name, highScores } = useAccount();
  const { outboxTick, bests } = useStore();
  const [week, setWeek] = useState(true);
  const [board, setBoard] = useState<Board | null>(null);
  const [failed, setFailed] = useState(false);
  const [editing, setEditing] = useState(false);
  const uid = user?.id;
  const ask = useRef(0);                          // only the newest request may draw
  const load = useCallback(async () => {
    const me = ++ask.current;
    const b = await highScores(game, week);
    if (me !== ask.current) return;
    setFailed(!b); if (b) setBoard(b);
  }, [highScores, game, week]);
  useEffect(() => { if (uid) load(); return () => { ask.current++; }; }, [uid, load, outboxTick]);
  if (!enabled) return null;                      // no accounts in this build, so nobody to compare with

  if (!user) return (
    <Card style={s.cabinet}>
      <Text style={s.marquee} accessibilityRole="header">HIGH SCORES</Text>
      <T mute>Sign in to see the board and put your score on it. A round you’ve already finished will count.</T>
      <Btn kind="sec" title="Sign in or create an account" onPress={signIn} style={{ marginTop: 10 }} />
    </Card>
  );
  const me = board?.me, first = !!me && !me.initials && bests[game] > 0;
  return (
    <Card style={s.cabinet}>
      <Text style={s.marquee} accessibilityRole="header">HIGH SCORES</Text>
      {me && (first || editing) && <Entry me={me} name={name} first={first} done={() => { setEditing(false); load(); }} cancel={() => setEditing(false)} />}
      <Row style={{ gap: 8, justifyContent: 'center', marginBottom: 12 }}>
        <Chip on={week} text="This week" onPress={() => { if (!week) { setBoard(null); setWeek(true); } }} />
        <Chip on={!week} text="All time" onPress={() => { if (week) { setBoard(null); setWeek(false); } }} />
      </Row>
      {failed && <><T mute>Couldn’t reach the high scores. Your own score is saved on this phone and will be sent when you’re back online.</T>
        <Btn kind="link" title="Try again" onPress={load} style={{ alignSelf: 'flex-start' }} /></>}
      {!board && !failed && <T mute>Loading…</T>}
      {board && !board.rows.length && <T mute style={{ textAlign: 'center' }}>{week ? 'Nobody is on the board this week. Set the score to beat.' : 'No scores yet. Set the first one to beat.'}</T>}
      {!!board?.rows.length && <View style={s.line}><Text style={[s.px, s.rank, s.head]}>RANK</Text><Text style={[s.px, s.pts, s.head]}>SCORE</Text><Text style={[s.px, s.ini, s.head]}>NAME</Text></View>}
      {board?.rows.map((p, k) => <Line key={k} p={p} />)}
      {me?.rank != null && me.initials && !board!.rows.some(p => p.me) && <Line p={{ ...me, initials: me.initials, rank: me.rank, points: me.points!, me: true }} />}
      {me?.initials && !editing && <Btn kind="link" title="Change my initials or city" onPress={() => setEditing(true)} style={{ alignSelf: 'center', marginTop: 8 }} />}
    </Card>
  );
}

const TOP = [C.warn, C.silver, '#e08a4f'];
function Line({ p }: { p: Player }) {
  const color = p.me ? C.ok : TOP[p.rank - 1] || C.blue2, place = p.city && p.state ? `${p.city}, ${p.state}` : '';
  return (
    <View accessible accessibilityLabel={`${ordinal(p.rank)}, ${p.initials.split('').join(' ')}${p.me ? ', you' : ''}, ${p.points} points${place ? `, ${place}` : ''}`} style={{ paddingVertical: 7 }}>
      <View style={s.line}>
        <Text style={[s.px, s.rank, { color }]}>{ordinal(p.rank)}</Text>
        <Text style={[s.px, s.pts, { color }]}>{p.points}</Text>
        <Text style={[s.px, s.ini, { color }]}>{p.initials}</Text>
      </View>
      {(!!place || p.me) && <Text style={[s.place, { color: p.me ? C.ok : C.mute }]}>{[p.me && 'You', place].filter(Boolean).join(' · ')}</Text>}
    </View>
  );
}

const AZ = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
function Entry({ me, name, first, done, cancel }: { me: Board['me']; name: string; first: boolean; done: () => void; cancel: () => void }) {
  const { setPlayer } = useAccount();
  const [ini, setIni] = useState(() => (me.initials || name.split(/\s+/).map(w => w[0]).join('').toUpperCase().replace(/[^A-Z]/g, '') + 'AAA').slice(0, 3).split(''));
  const [show, setShow] = useState(!!me.city);
  const [city, setCity] = useState(me.city || '');
  const [state, setState] = useState(me.state || '');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const turn = (k: number, d: number) => setIni(x => x.map((c, j) => j === k ? AZ[(AZ.indexOf(c) + d + 26) % 26] : c));
  const save = async () => {
    const c = city.trim(), st = state.trim().toUpperCase();
    if (show && !cityOk(c)) return setErr('Enter your city, using letters only.');
    if (show && !STATES.includes(st)) return setErr('Enter your state as two letters, like TX.');
    setBusy(true); setErr('');
    const e = await setPlayer({ initials: ini.join(''), city: show ? c : null, state: show ? st : null });
    setBusy(false);
    if (e) setErr(e); else done();
  };
  return (
    <View style={s.entry}>
      <T style={{ fontWeight: '700', textAlign: 'center' }}>{first ? 'Enter your initials to get on the board' : 'Your initials'}</T>
      <Row style={{ justifyContent: 'center', gap: 14, marginVertical: 8 }}>
        {ini.map((c, k) => (
          <View key={k} style={{ alignItems: 'center' }}>
            <Pressable style={s.arrow} onPress={() => turn(k, 1)} accessibilityRole="button" accessibilityLabel={`Letter ${k + 1}, now ${c}. Next letter`}><Text style={s.arrowT}>▲</Text></Pressable>
            <Text style={[s.px, { fontSize: 34, lineHeight: 42, color: C.warn }]}>{c}</Text>
            <Pressable style={s.arrow} onPress={() => turn(k, -1)} accessibilityRole="button" accessibilityLabel={`Letter ${k + 1}, now ${c}. Previous letter`}><Text style={s.arrowT}>▼</Text></Pressable>
          </View>
        ))}
      </Row>
      <Pressable onPress={() => setShow(!show)} accessibilityRole="checkbox" accessibilityState={{ checked: show }} style={s.agree}>
        <View style={[s.box, show && { backgroundColor: C.blue, borderColor: C.blue }]}><Text style={{ color: '#fff', fontWeight: '800' }}>{show ? '✓' : ''}</Text></View>
        <T style={{ flex: 1 }}>Show my city and state. Everyone who plays will see them.</T>
      </Pressable>
      {show && (
        <Row style={{ flexWrap: 'nowrap', marginTop: 8 }}>
          <TextInput value={city} onChangeText={setCity} placeholder="City" placeholderTextColor={C.mute} maxLength={28} accessibilityLabel="City" style={[s.input, { flex: 1, minWidth: 0 }]} />
          <TextInput value={state} onChangeText={x => setState(x.toUpperCase())} placeholder="State" placeholderTextColor={C.mute} maxLength={2} autoCapitalize="characters" autoCorrect={false} accessibilityLabel="State, two letters" style={[s.input, { width: 76 }]} />
        </Row>
      )}
      {!!err && <T style={{ color: C.bad, marginTop: 8 }}>{err}</T>}
      <Btn title={busy ? 'Saving…' : 'Save'} disabled={busy} onPress={save} style={{ marginTop: 12 }} />
      {!first && <Btn kind="link" title="Cancel" onPress={cancel} style={{ alignSelf: 'center' }} />}
    </View>
  );
}

const s = StyleSheet.create({
  score: { color: C.ink, fontSize: 64, fontWeight: '800', lineHeight: 72, fontVariant: ['tabular-nums'] },
  count: { flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' },
  big: { color: C.ink, fontSize: 110, fontWeight: '800' },
  running: { color: C.ink, fontSize: 24, fontWeight: '800', fontVariant: ['tabular-nums'] },
  quit: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'flex-end' },
  clock: { height: 10, borderRadius: 5, backgroundColor: C.line, overflow: 'hidden' },
  sec: { color: C.ink, fontSize: 20, fontWeight: '800', width: 32, textAlign: 'right', fontVariant: ['tabular-nums'] },
  stem: { color: C.ink, fontSize: 19, fontWeight: '700', lineHeight: 26, marginTop: 4 },
  strip: { borderRadius: 8, overflow: 'hidden', backgroundColor: '#fff7f7' },
  second: { borderTopWidth: 3, borderTopColor: C.bg },
  cover: { position: 'absolute', top: 0, bottom: 0, left: 0, backgroundColor: '#fff7f7' },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 2, borderColor: C.line, backgroundColor: C.panel2, borderRadius: 12, padding: 10, marginVertical: 4, minHeight: 56 },
  good: { borderColor: C.ok }, bad: { borderColor: C.bad },
  letter: { width: 34, height: 34, borderRadius: 8, backgroundColor: C.blue, alignItems: 'center', justifyContent: 'center' },
  letterT: { color: '#fff', fontWeight: '800', fontSize: 16 },
  choiceT: { color: C.ink, fontSize: 16, lineHeight: 21, fontWeight: '600', flex: 1 },
  verdict: { fontSize: 24, fontWeight: '800', marginBottom: 4 },
  foot: { borderTopWidth: 1, borderTopColor: C.line, backgroundColor: C.panel, paddingHorizontal: 18, paddingTop: 12 },
  miss: { borderTopWidth: 1, borderTopColor: C.line, paddingVertical: 12 },
  cabinet: { backgroundColor: '#000', borderColor: C.blue, borderWidth: 2 },
  px: { fontFamily: PIXEL, fontSize: 14, color: C.ink },
  marquee: { fontFamily: PIXEL, fontSize: 18, lineHeight: 26, color: C.bad, textAlign: 'center', marginTop: 4, marginBottom: 14 },
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', maxWidth: 420, width: '100%', alignSelf: 'center' },
  head: { color: C.mute, fontSize: 11 },
  rank: { width: 66 }, pts: { width: 84, textAlign: 'right' }, ini: { width: 66, textAlign: 'right' },
  place: { fontSize: 13, textAlign: 'right', marginTop: 4, maxWidth: 420, width: '100%', alignSelf: 'center' },
  entry: { borderWidth: 1, borderColor: C.line, borderRadius: 10, padding: 14, marginBottom: 14 },
  arrow: { width: 56, height: 44, alignItems: 'center', justifyContent: 'center' },
  arrowT: { color: C.blue2, fontSize: 20 },
  agree: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 },
  box: { width: 26, height: 26, borderRadius: 5, borderWidth: 2, borderColor: C.mute, alignItems: 'center', justifyContent: 'center' },
  input: { minHeight: 48, borderWidth: 2, borderColor: C.line, borderRadius: 10, paddingHorizontal: 12, color: C.ink, fontSize: 16, backgroundColor: C.panel2 },
});
