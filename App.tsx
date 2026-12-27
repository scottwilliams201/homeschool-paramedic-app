import React, { useCallback, useState } from 'react';
import { View, Text, Pressable, StyleSheet, ActivityIndicator } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { C } from './src/theme';
import { StoreProvider, useStore } from './src/store';
import { PurchasesProvider, usePurchases } from './src/purchases';
import { pick, diagnostic } from './src/model';
import { CONFIG } from './src/config';
import { Nav } from './src/TopicRow';
import { Home } from './src/screens/Home';
import { Topics } from './src/screens/Topics';
import { Videos } from './src/screens/Videos';
import { Request } from './src/screens/Request';
import { Settings } from './src/screens/Settings';
import { Quiz, Session, Result } from './src/screens/Quiz';
import { Results } from './src/screens/Results';
import { Paywall } from './src/screens/Paywall';
import { Cases, freeCase } from './src/screens/Cases';
import { Drugs } from './src/screens/Drugs';
import { GameScreen } from './src/screens/Game';
import { ClassGame } from './src/screens/ClassGame';
import { Game } from './src/games/engine';
import { SignIn, Profile } from './src/screens/SignIn';
import { AccountProvider, useAccount } from './src/account';
import { FeedbackProvider } from './src/Feedback';
import { CasePlayer } from './src/screens/CasePlayer';
import { Case } from './src/bank';

type Tab = 'home' | 'topics' | 'cases' | 'videos' | 'request' | 'settings';
const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'home', label: 'Progress', icon: '◎' },
  { id: 'topics', label: 'Topics', icon: '☰' },
  { id: 'cases', label: 'Cases', icon: '✚' },
  { id: 'videos', label: 'Videos', icon: '▶' },
  { id: 'settings', label: 'Settings', icon: '⚙' },
];

// Asks a new student to sign in once; after that it is up to them.
function Gate() {
  const { ready } = useStore();
  const { enabled, loading, user, needsProfile, level } = useAccount();
  const [ask, setAsk] = useState(true);
  if (!ready || loading) return <View style={[s.fill, { alignItems: 'center', justifyContent: 'center' }]}><ActivityIndicator color={C.blue2} /></View>;
  if (enabled && !user && ask) return <SignIn close={() => setAsk(false)} />;
  if (needsProfile) return <Profile />;
  return <Main key={level} signIn={() => setAsk(true)} />;
}

function Main({ signIn }: { signIn: () => void }) {
  const { log, setDiagnosticDone } = useStore();
  const { pro } = usePurchases();
  const ins = useSafeAreaInsets();
  const [tab, setTab] = useState<Tab>('home');
  const [session, setSession] = useState<Session | null>(null);
  const [results, setResults] = useState<Result[] | null>(null);
  const [paywall, setPaywall] = useState(false);
  const [reqTopic, setReqTopic] = useState<string | undefined>();
  const [kase, setKase] = useState<Case | null>(null);

  const [inClass, setInClass] = useState(false);
  const [game, setGame] = useState<Game | null>(null);
  const [drugs, setDrugs] = useState(false);

  const needPro = useCallback(() => { if (pro) return true; setPaywall(true); return false; }, [pro]);
  const start = (qs: Session['qs'], label: string, kind: Session['kind'] = 'practice') => {
    if (kind === 'practice' && !needPro()) return;
    if (qs.length) { setResults(null); setSession({ qs, label, kind }); }
  };
  const nav: Nav = {
    drill: t => start(pick(log, 5, q => q.topic === t), t),
    request: t => { setReqTopic(t); setSession(null); setResults(null); setTab('request'); },
    needPro,
  };
  const smart = () => start(pick(log, 10), 'Smart practice');
  const diag = () => start(diagnostic(log, CONFIG.freeDiagnosticSize), 'Diagnostic', 'diag');

  if (paywall) return <Paywall close={() => setPaywall(false)} signIn={signIn} />;
  if (inClass) return <ClassGame close={() => setInClass(false)} />;
  if (game) return <GameScreen game={game} close={() => setGame(null)} signIn={signIn} />;
  if (drugs) return <Drugs close={() => setDrugs(false)} needPro={needPro} openGame={setGame} />;
  if (kase) return <CasePlayer key={kase.id} c={kase} close={() => { setKase(null); setTab('cases'); }} />;
  if (session && !results) return (
    <Quiz key={session.label + session.qs[0]?.id} session={session} needPro={needPro} onRequest={nav.request}
      onDone={r => { if (session.kind === 'diag' && r.length) setDiagnosticDone(); if (r.length) setResults(r); else setSession(null); }} />
  );
  if (session && results) return (
    <Results results={results} label={session.label} isDiag={session.kind === 'diag'} pro={pro} nav={nav}
      again={smart} home={() => { setSession(null); setResults(null); setTab('home'); }} upgrade={() => setPaywall(true)} />
  );

  return (
    <View style={s.fill}>
      <View style={s.fill}>
        {tab === 'home' && <Home nav={nav} startSmart={smart} startDiag={diag} startArea={(a, n) => start(pick(log, n, q => q.area === a), a)} openCases={() => setTab('cases')} openRequest={() => { setReqTopic(undefined); setTab('request'); }} openGame={setGame} openDrugs={() => setDrugs(true)} openClass={() => setInClass(true)} signIn={signIn} />}
        {tab === 'cases' && <Cases pro={pro} open={c => { if (c.id === freeCase() || needPro()) setKase(c); }} />}
        {tab === 'topics' && <Topics nav={nav} />}
        {tab === 'videos' && <Videos nav={nav} openRequest={() => { setReqTopic(undefined); setTab('request'); }} />}
        {tab === 'request' && <Request preset={reqTopic} />}
        {tab === 'settings' && <Settings upgrade={() => setPaywall(true)} signIn={signIn} />}
      </View>
      <View style={[s.tabs, { paddingBottom: Math.max(ins.bottom, 8) }]} accessibilityRole="tablist">
        {TABS.map(t => (
          <Pressable key={t.id} onPress={() => setTab(t.id)} style={s.tab} accessibilityRole="tab" accessibilityState={{ selected: tab === t.id }} accessibilityLabel={t.label}>
            <Text style={[s.icon, tab === t.id && { color: C.blue2 }]}>{t.icon}</Text>
            <Text style={[s.tabT, tab === t.id && { color: C.blue2 }]}>{t.label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <StoreProvider>
        <AccountProvider>
          <PurchasesProvider>
            <FeedbackProvider>
              <StatusBar style="light" />
              <Gate />
            </FeedbackProvider>
          </PurchasesProvider>
        </AccountProvider>
      </StoreProvider>
    </SafeAreaProvider>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1, backgroundColor: C.bg },
  tabs: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: C.line, backgroundColor: '#0a0c0f', paddingTop: 6 },
  tab: { flex: 1, alignItems: 'center', minHeight: 48, justifyContent: 'center' },
  icon: { color: C.mute, fontSize: 20 },
  tabT: { color: C.mute, fontSize: 12, fontWeight: '600', marginTop: 2 },
});
