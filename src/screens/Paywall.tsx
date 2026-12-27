import React, { useState, useEffect } from 'react';
import { View, Text, Image, Platform, StyleSheet, Pressable } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { C } from '../theme';
import { Screen, H1, T, Btn, Card, Row } from '../ui';
import { CONFIG } from '../config';
import { QUESTIONS, TOPICS, CASES, REFRESHER } from '../bank';
import { say } from '../dialog';
import { usePurchases } from '../purchases';
import { useAccount } from '../account';

const PERIOD: Record<string, string> = { MONTHLY: 'month', ANNUAL: 'year', WEEKLY: 'week', THREE_MONTH: '3 months', SIX_MONTH: '6 months', TWO_MONTH: '2 months' };

export function Paywall({ close, signIn }: { close: () => void; signIn: () => void }) {
  const { pkgs, available, buy, restore, busy, pro } = usePurchases();
  const [sel, setSel] = useState(0);
  useEffect(() => { if (sel >= pkgs.length) setSel(0); }, [pkgs.length, sel]);
  const pkg = pkgs[sel];
  const { enabled, user } = useAccount();
  const period = pkg ? PERIOD[pkg.packageType] : undefined;
  const price = pkg?.product.priceString;
  const sub = !!period;
  // Savings of a longer plan against paying monthly, e.g. 3 months at $24.99 vs 3 x $9.99.
  const monthly = pkgs.find(p => p.packageType === 'MONTHLY');
  const months: Record<string, number> = { THREE_MONTH: 3, SIX_MONTH: 6, ANNUAL: 12, TWO_MONTH: 2 };
  const save = (p: typeof pkg) => {
    const n = p && months[p.packageType];
    if (!n || !monthly) return null;
    const pct = Math.round((1 - p.product.price / (monthly.product.price * n)) * 100);
    return pct > 0 ? `Save ${pct}%` : null;
  };
  const perks = [
    `All ${QUESTIONS.length} questions across ${TOPICS.length} topics, with rationales`,
    `${CASES.length} exam-format case studies that unfold ${REFRESHER ? 'one patient at a time' : 'like the new paramedic exam'}`,
    'Smart practice that drills your weakest topics',
    ...(REFRESHER ? [] : ['Your “Ready to test” score, weighted like the paramedic exam']),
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
      {enabled && !user && (
        <Card>
          <T>Already have an account, or did your instructor give you access? Sign in first. It also keeps your subscription with you if you change phones.</T>
          <Btn kind="sec" title="Sign in or create an account" onPress={signIn} style={{ marginTop: 10 }} />
        </Card>
      )}
      {pkgs.length === 0 ? (
        <Card style={{ alignItems: 'center' }}><T mute>{Platform.OS === 'web' ? 'You can’t subscribe in the browser version. If your instructor gave you access, sign in with the email they have for you.' : 'Loading prices from the App Store…'}</T></Card>
      ) : pkgs.map((p, i) => {
        const per = PERIOD[p.packageType];
        const on = i === sel;
        const badge = save(p);
        return (
          <Pressable key={p.identifier} onPress={() => setSel(i)} accessibilityRole="radio" accessibilityState={{ selected: on }}>
            <Card style={{ borderColor: on ? C.blue : C.line, borderWidth: on ? 2 : 1 }}>
              <Row style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                <View style={{ flex: 1 }}>
                  <T style={{ fontWeight: '700' }}>{per === 'month' ? 'Monthly' : per ? `Every ${per}` : 'Full access'}</T>
                  {badge && <T small style={{ color: C.ok }}>{badge}</T>}
                </View>
                <Text style={s.price}>{p.product.priceString}</Text>
              </Row>
              <T small mute>{per ? `per ${per}, renews automatically` : 'one-time purchase'}</T>
            </Card>
          </Pressable>
        );
      })}
      {Platform.OS !== 'web' && <>
      <Btn title={busy ? 'Working…' : sub ? 'Subscribe' : 'Unlock everything'} disabled={busy || !available}
        onPress={async () => { if (!pkg) return; const err = await buy(pkg); if (err) say('Purchase', err); }} style={{ marginTop: 16 }} />
      <Btn kind="sec" title="Restore purchases" disabled={busy} onPress={async () => say(await restore())} style={{ marginTop: 10 }} />
      </>}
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
  price: { color: C.ink, fontSize: 28, fontWeight: '800' },
});
