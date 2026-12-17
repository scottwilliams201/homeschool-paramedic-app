import React from 'react';
import { Alert, Linking } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import * as Application from 'expo-application';
import { Screen, H1, H2, T, Btn, Card } from '../ui';
import { CONFIG } from '../config';
import { BANK_VERSION, QUESTIONS } from '../bank';
import { useStore } from '../store';
import { usePurchases } from '../purchases';

export function Settings({ upgrade }: { upgrade: () => void }) {
  const { reset } = useStore();
  const { pro, restore, busy } = usePurchases();
  return (
    <Screen>
      <H1>Settings</H1>
      <Card>
        <H2>Your plan</H2>
        <T mute>{pro ? 'Full access is active. Thank you!' : 'Free: the diagnostic test, one case study, and topic requests.'}</T>
        {!pro && <Btn title="See plans" onPress={upgrade} style={{ marginTop: 12 }} />}
        <Btn kind="sec" title={busy ? 'Checking…' : 'Restore purchases'} disabled={busy} onPress={async () => Alert.alert(await restore())} style={{ marginTop: 10 }} />
        <T small mute style={{ marginTop: 10 }}>Manage or cancel a subscription in your iPhone Settings, under your name, then Subscriptions.</T>
      </Card>
      <Card>
        <H2>Help</H2>
        <Btn kind="link" title={`Email ${CONFIG.supportEmail}`} onPress={() => Linking.openURL(`mailto:${CONFIG.supportEmail}`).catch(() => {})} />
        <Btn kind="link" title="Privacy policy" onPress={() => WebBrowser.openBrowserAsync(CONFIG.privacyUrl)} />
        <Btn kind="link" title="Terms of use" onPress={() => WebBrowser.openBrowserAsync(CONFIG.termsUrl)} />
      </Card>
      <Card>
        <H2>Progress</H2>
        <T mute>Your answers and scores are stored only on this phone.</T>
        <Btn kind="sec" title="Reset my progress" style={{ marginTop: 10 }} onPress={() =>
          Alert.alert('Reset progress?', 'This erases every answer and score on this phone. It cannot be undone.', [
            { text: 'Cancel', style: 'cancel' }, { text: 'Reset', style: 'destructive', onPress: reset }])} />
      </Card>
      <Card>
        <H2>About</H2>
        <T small mute>{CONFIG.brand} · version {Application.nativeApplicationVersion ?? '1.0'} · {QUESTIONS.length} questions (bank {BANK_VERSION})</T>
        <T small mute style={{ marginTop: 8 }}>For exam preparation only. Not medical advice or medical direction; always follow your local protocols and medical director. Not affiliated with or endorsed by the National Registry of Emergency Medical Technicians.</T>
      </Card>
    </Screen>
  );
}
