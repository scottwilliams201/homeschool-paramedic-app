import React, { useState } from 'react';
import { Linking, Platform } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import * as Application from 'expo-application';
import { Screen, H1, H2, T, Btn, Card } from '../ui';
import { CONFIG } from '../config';
import { BANK_VERSION, QUESTIONS } from '../bank';
import { useStore } from '../store';
import { usePurchases } from '../purchases';
import { useAccount } from '../account';
import { useFeedback } from '../Feedback';
import { confirm, say } from '../dialog';
import { LevelPicker } from './SignIn';

export function Settings({ upgrade, signIn }: { upgrade: () => void; signIn: () => void }) {
  const { reset } = useStore();
  const { pro, restore, busy } = usePurchases();
  const { enabled, user, name, level, levelLocked, freeAccess, group, saveProfile, signOut, deleteAccount, classQuiz } = useAccount();
  const feedback = useFeedback();
  const [working, setWorking] = useState(false);
  const leave = async (f: () => Promise<string | null>) => { setWorking(true); const e = await f(); setWorking(false); if (e) say('Not yet', e); };
  return (
    <Screen>
      <H1>Settings</H1>
      {enabled && (
        <Card>
          <H2>Your account</H2>
          {user ? <>
            <T>{name || user.email}</T>
            {!!name && <T small mute>{user.email}</T>}
            <Btn kind="sec" title={working ? 'Working…' : 'Sign out'} disabled={working} onPress={() => leave(signOut)} style={{ marginTop: 12 }} />
            <Btn kind="link" title="Delete my account" disabled={working} onPress={() =>
              confirm('Delete your account?', 'This erases your account, answers, scores and requests for good. It does not cancel a subscription; cancel that with the App Store or Google Play.', 'Delete', () => leave(deleteAccount))} />
          </> : <>
            <T mute>Sign in to save your progress and keep it when you change phones.</T>
            <Btn title="Sign in or create an account" onPress={signIn} style={{ marginTop: 12 }} />
          </>}
        </Card>
      )}
      <Card>
        <H2>Your level</H2>
        <T small mute style={{ marginBottom: 10 }}>{levelLocked ? 'Set by your instructor.' : 'This decides which questions you get.'}</T>
        {levelLocked ? <T>{level === 'AEMT' ? 'Advanced EMT' : level}</T> : <LevelPicker value={level} onChange={l => saveProfile({ level: l })} />}
      </Card>
      <Card>
        <H2>Your plan</H2>
        <T mute>{freeAccess ? `Full access, free${group ? ` with ${group}` : ''}.` : pro ? 'Full access is active. Thank you!' : 'Free: the diagnostic test, one case study, and topic requests.'}</T>
        {!pro && <Btn title="See plans" onPress={upgrade} style={{ marginTop: 12 }} />}
        {!freeAccess && Platform.OS !== 'web' && <>
        <Btn kind="sec" title={busy ? 'Checking…' : 'Restore purchases'} disabled={busy} onPress={async () => say(await restore())} style={{ marginTop: 10 }} />
        <T small mute style={{ marginTop: 10 }}>Manage or cancel a subscription in your iPhone Settings, under your name, then Subscriptions.</T>
        </>}
      </Card>
      <Card>
        <H2>Help</H2>
        <Btn kind="sec" title="Tell us how it’s going" onPress={() => feedback({ kind: 'feedback' })} style={{ marginBottom: 6 }} />
        <Btn kind="link" title={`Email ${CONFIG.supportEmail}`} onPress={() => Linking.openURL(`mailto:${CONFIG.supportEmail}`).catch(() => {})} />
        <Btn kind="link" title="Privacy policy" onPress={() => WebBrowser.openBrowserAsync(CONFIG.privacyUrl)} />
        <Btn kind="link" title="Terms of use" onPress={() => WebBrowser.openBrowserAsync(CONFIG.termsUrl)} />
      </Card>
      <Card>
        <H2>Progress</H2>
        <T mute>{user ? 'Your answers and scores are saved to your account.' : 'Your answers and scores are stored only on this phone.'}</T>
        <Btn kind="sec" title="Reset my progress" style={{ marginTop: 10 }} onPress={() =>
          confirm('Reset progress?', `This erases every answer and score ${user ? 'in your account' : 'on this phone'}. It cannot be undone.${classQuiz?.before ? ' Your class quiz results are kept.' : ''}`, 'Reset', reset)} />
      </Card>
      <Card>
        <H2>About</H2>
        <T small mute>{CONFIG.brand} · version {Application.nativeApplicationVersion ?? '1.0'} · {QUESTIONS.length} questions (bank {BANK_VERSION})</T>
        <T small mute style={{ marginTop: 8 }}>For exam preparation only. Not medical advice or medical direction; always follow your local protocols and medical director. Not affiliated with or endorsed by the National Registry of Emergency Medical Technicians.</T>
      </Card>
    </Screen>
  );
}
