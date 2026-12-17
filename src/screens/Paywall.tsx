import React from 'react';
import { View, Text, Image, StyleSheet, Alert } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { C } from '../theme';
import { Screen, H1, T, Btn, Card, Row } from '../ui';
import { CONFIG } from '../config';
import { QUESTIONS, TOPICS, CASES } from '../bank';
import { usePurchases } from '../purchases';

const PERIOD: Record<string, string> = { MONTHLY: 'month', ANNUAL: 'year', WEEKLY: 'week', THREE_MONTH: '3 months', SIX_MONTH: '6 months', TWO_MONTH: '2 months' };

export function Paywall({ close }: { close: () => void }) {
  const { pkg, available, buy, restore, busy, pro } = usePurchases();
  const period = pkg ? PERIOD[pkg.packageType] : undefined;
  const price = pkg?.product.priceString;
  const sub = !!period;
  const perks = [
    `All ${QUESTIONS.length} questions across ${TOPICS.length} topics, with rationales`,
    `${CASES.length} exam-format case studies that unfold like the new paramedic exam`,
    'Smart practice that drills your weakest topics',
    'Your “Ready to test” score, weighted like the paramedic exam',
    'Every instructor video, as they are released',
    'ECG strips, capnography, drag-and-drop and options-box questions',
  ];
  if (pro) return (
    <Screen><H1>You’re all set</H1><T mute>Full access is active.</T><Btn title="Continue" onPress={close} style={{ marginTop: 16 }} /></Screen>
  );
  return (
    <Screen>
      <Row style={{ justifyContent: 'flex-end' }}><Btn kind="link" title="Not now" onPress={close} /></Row>
      <View style={{ alignItems: 'center' }}>
        <Image source={require('../../assets/logo.png')} style={{ width: 120, height: 128 }} accessibilityIgnoresInvertColors />
      </View>
      <H1 style={{ textAlign: 'center', marginTop: 12 }}>Your paramedic tutor</H1>
      <T mute style={{ textAlign: 'center' }}>Less than the cost of one hour of private tutoring.</T>
      <Card>
        {perks.map(p => <Row key={p} style={{ flexWrap: 'nowrap', marginVertical: 4, alignItems: 'flex-start' }}><Text style={s.tick}>✓</Text><T style={{ flex: 1 }}>{p}</T></Row>)}
      </Card>
      <Card style={{ alignItems: 'center', borderColor: C.blue }}>
        <Text style={s.price}>{price ?? '—'}</Text>
        <T mute>{sub ? `per ${period}, renews automatically` : price ? 'one-time purchase' : 'Loading price from the App Store…'}</T>
      </Card>
      <Btn title={busy ? 'Working…' : sub ? 'Subscribe' : 'Unlock everything'} disabled={busy || !available}
        onPress={async () => { const err = await buy(); if (err) Alert.alert('Purchase', err); }} style={{ marginTop: 16 }} />
      <Btn kind="sec" title="Restore purchases" disabled={busy} onPress={async () => Alert.alert(await restore())} style={{ marginTop: 10 }} />
      {sub && (
        <T small mute style={{ marginTop: 14 }}>
          Payment is charged to your Apple Account at confirmation. The subscription renews automatically at {price} per {period} unless you cancel at least 24 hours before the end of the current period. Manage or cancel any time in your iPhone Settings under your name, then Subscriptions.
        </T>
      )}
      <Row style={{ justifyContent: 'center', gap: 20 }}>
        <Btn kind="link" title="Terms of use" onPress={() => WebBrowser.openBrowserAsync(CONFIG.termsUrl)} />
        <Btn kind="link" title="Privacy policy" onPress={() => WebBrowser.openBrowserAsync(CONFIG.privacyUrl)} />
      </Row>
    </Screen>
  );
}
const s = StyleSheet.create({
  tick: { color: C.ok, fontWeight: '800', fontSize: 18, width: 26 },
  price: { color: C.ink, fontSize: 44, fontWeight: '800' },
});
