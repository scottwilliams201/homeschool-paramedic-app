// The drug library: look up a drug, run flashcards, or start a medication game.
import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { C } from '../theme';
import { LEVEL } from '../bank';
import { DRUGS, GROUPS, Med } from '../drugs';
import { inLevel, MED_GAMES } from '../games/meds';
import { Game } from '../games/engine';
import { useStore } from '../store';
import { Bar, Btn, Card, H1, H2, Pill, Row, Screen, T } from '../ui';
import { Chip } from './Home';

type DrugSet = 'mine' | 'critical' | 'home';
const inSet = (m: Med, set: DrugSet) => set === 'home' ? m.kind === 'home'
  : m.kind === 'given' && (set === 'mine' ? inLevel(m.level, LEVEL) : !inLevel(m.level, LEVEL));

export function Drugs({ close, needPro, openGame }: { close: () => void; needPro: () => boolean; openGame: (g: Game) => void }) {
  const { bests, known, setKnown } = useStore();
  const sets = ([['mine', 'My level'], ['critical', LEVEL === 'Paramedic' ? 'Critical care' : 'Higher levels'], ['home', 'Home meds']] as [DrugSet, string][])
    .filter(([id]) => DRUGS.some(m => inSet(m, id)));
  const [set, setSet] = useState<DrugSet>(sets[0]?.[0] ?? 'mine');
  const [find, setFind] = useState('');
  const [open, setOpen] = useState<Med | null>(null);
  const [deck, setDeck] = useState<Med[] | null>(null);

  const word = find.trim().toLowerCase();
  // A search looks through every drug, whichever set is showing.
  const list = useMemo(() => DRUGS.filter(m => word
    ? [m.name, m.brand, m.drugClass, ...m.uses.map(u => u.text)].some(t => t?.toLowerCase().includes(word)) : inSet(m, set)), [word, set]);
  const cards = DRUGS.filter(m => inSet(m, set));
  const toLearn = cards.filter(m => !known[m.id]);
  const games = MED_GAMES.filter(g => g.pool().length);

  if (deck) return <Flashcards deck={deck} close={() => setDeck(null)} />;
  if (open) return <DrugPage m={open} close={() => setOpen(null)} />;

  return (
    <Screen>
      <Btn kind="link" title="← Back" onPress={close} style={{ alignSelf: 'flex-start' }} />
      <H1>Drug library</H1>
      <T mute>Doses are the usual ones from national sources. On a call, follow your own protocols.</T>

      {games.length > 0 && <Card>
        <H2>Medication games</H2>
        {games.map((g, i) => (
          <Pressable key={g.id} onPress={() => openGame(g)} accessibilityRole="button" style={[s.line, i > 0 && s.rule]}>
            <View style={{ flex: 1 }}>
              <Text style={s.name}>{g.title}</Text>
              <T small mute>{bests[g.id] ? `Your best is ${bests[g.id].toLocaleString()}` : g.pitch}</T>
            </View>
            <Text style={s.go}>Play</Text>
          </Pressable>
        ))}
      </Card>}

      <View style={s.chips}>{sets.map(([id, label]) => <Chip key={id} on={set === id && !word} text={label} onPress={() => { setSet(id); setFind(''); }} />)}</View>

      {!word && <Card>
        <H2>Flashcards</H2>
        <T mute>{cards.length - toLearn.length} of {cards.length} marked as known</T>
        <View style={{ marginVertical: 10 }}><Bar value={cards.length ? 1 - toLearn.length / cards.length : 0} /></View>
        {toLearn.length ? <Btn title={toLearn.length > 10 ? 'Study 10 cards' : `Study ${toLearn.length} ${toLearn.length === 1 ? 'card' : 'cards'}`} onPress={() => { if (needPro()) setDeck([...toLearn].sort(() => Math.random() - 0.5).slice(0, 10)); }} />
          : <Btn kind="sec" title="Start over" onPress={() => setKnown(cards.map(m => m.id), false)} />}
      </Card>}

      <TextInput value={find} onChangeText={setFind} placeholder="Search by drug, brand, class or problem" placeholderTextColor={C.mute}
        accessibilityLabel="Search drugs" autoCorrect={false} style={s.find} />
      {!list.length && <T mute style={{ marginTop: 14 }}>No drug matches “{find.trim()}”.</T>}
      {GROUPS.map(g => ({ g, in: list.filter(m => m.group === g) })).filter(x => x.in.length).map(x => (
        <Card key={x.g}>
          <H2>{x.g}</H2>
          {x.in.map((m, i) => (
            <Pressable key={m.id} onPress={() => { if (needPro()) setOpen(m); }} accessibilityRole="button" style={[s.line, i > 0 && s.rule]}>
              <View style={{ flex: 1 }}>
                <Text style={s.name}>{m.name}</Text>
                <T small mute>{m.drugClass}{word && m.kind === 'home' ? ' · home med' : ''}</T>
              </View>
              <Text style={s.go}>›</Text>
            </Pressable>
          ))}
        </Card>
      ))}
    </Screen>
  );
}

function Facts({ m }: { m: Med }) {
  return (
    <>
      <Fact label="Class" text={m.drugClass} />
      <Fact label="How it works" text={m.mechanism} />
      <View style={s.fact}>
        <Text style={s.label}>{m.kind === 'home' ? 'Why patients take it' : 'When to give it and how much'}</Text>
        {m.uses.map(u => (
          <View key={u.key} style={{ marginTop: 4 }}>
            <T>{u.text}{u.level && u.level !== m.level ? ` (${u.level === 'AEMT' ? 'Advanced EMT' : u.level.toLowerCase()})` : ''}</T>
            {u.dose && <Text style={s.dose}>{u.who ? `${u.who}: ` : ''}{u.dose}</Text>}
          </View>
        ))}
      </View>
      <Fact label={m.kind === 'home' ? 'Watch out for' : 'Avoid or use care'} text={m.avoid} />
      <Fact label="Side effects" text={m.effects} />
      <View style={s.tip}><Text style={s.label}>Remember</Text><T>{m.tip}</T></View>
    </>
  );
}
const Fact = ({ label, text }: { label: string; text: string }) => <View style={s.fact}><Text style={s.label}>{label}</Text><T>{text}</T></View>;

function DrugPage({ m, close }: { m: Med; close: () => void }) {
  return (
    <Screen key={m.id}>
      <Btn kind="link" title="← Drug library" onPress={close} style={{ alignSelf: 'flex-start' }} />
      <H1 style={{ marginBottom: 2 }}>{m.name}</H1>
      {m.brand && <T mute>{m.brand}</T>}
      <View style={{ marginTop: 8 }}><Pill text={m.kind === 'home' ? 'Home med' : m.level === 'AEMT' ? 'Advanced EMT' : m.level} color={C.blue2} /></View>
      <Card><Facts m={m} /></Card>
      {m.kind === 'given' && <T small mute style={{ marginTop: 12 }}>For study only. Your local protocols and medical director decide what you give.</T>}
    </Screen>
  );
}

function Flashcards({ deck, close }: { deck: Med[]; close: () => void }) {
  const { setKnown } = useStore();
  const [i, setI] = useState(0);
  const [shown, setShown] = useState(false);
  const [right, setRight] = useState(0);
  const m = deck[i];
  const next = (know: boolean) => {
    if (know) { setKnown([m.id], true); setRight(right + 1); }
    setShown(false); setI(i + 1);
  };
  if (!m) return (
    <Screen>
      <H1>Deck done</H1>
      <T>You knew {right} of {deck.length}. {right < deck.length ? 'The rest will come back next time.' : 'Those cards are out of the pile until you start over.'}</T>
      <Btn title="Back to the drug library" onPress={close} style={{ marginTop: 16 }} />
    </Screen>
  );
  return (
    <Screen key={`${i}-${shown}`}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Btn kind="link" title="← Stop" onPress={close} />
        <T mute>Card {i + 1} of {deck.length}</T>
      </Row>
      <Bar value={i / deck.length} />
      <Card style={{ borderColor: C.blue }}>
        <H1 style={{ marginBottom: 2 }}>{m.name}</H1>
        {m.brand && <T mute>{m.brand}</T>}
        {shown ? <Facts m={m} /> : <T style={{ marginTop: 18, marginBottom: 6 }}>{m.kind === 'home' ? 'Say the class and what it tells you about the patient.' : 'Say the class, how it works, when to give it and how much.'}</T>}
      </Card>
      {shown ? (
        <View style={{ gap: 10, marginTop: 16 }}>
          <Btn title="I know it" onPress={() => next(true)} />
          <Btn kind="sec" title="Show me again later" onPress={() => next(false)} />
        </View>
      ) : <Btn title="Flip the card" onPress={() => setShown(true)} style={{ marginTop: 16 }} />}
    </Screen>
  );
}

const s = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 16 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingVertical: 8 },
  rule: { borderTopWidth: 1, borderTopColor: C.line },
  name: { color: C.ink, fontSize: 17, fontWeight: '700' },
  go: { color: C.blue2, fontSize: 17, fontWeight: '700' },
  find: { minHeight: 48, borderWidth: 1, borderColor: C.line, borderRadius: 10, paddingHorizontal: 14, color: C.ink, backgroundColor: C.panel, fontSize: 16, marginTop: 14 },
  fact: { marginTop: 14 },
  label: { color: C.silver, fontSize: 14, fontWeight: '700', marginBottom: 2 },
  dose: { color: C.blue2, fontSize: 18, fontWeight: '700', marginTop: 2 },
  tip: { marginTop: 16, backgroundColor: C.panel2, borderRadius: 10, padding: 12 },
});
