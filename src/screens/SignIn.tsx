import React, { useState } from 'react';
import { View, Image, Text, TextInput, StyleSheet, TextInputProps } from 'react-native';
import { C } from '../theme';
import { Screen, H1, T, Btn, Card } from '../ui';
import { useAccount } from '../account';
import { Level } from '../bank';
import { Chip } from './Home';

const Field = ({ label, ...p }: TextInputProps & { label: string }) => (
  <View style={{ marginTop: 14 }}>
    <Text style={s.label}>{label}</Text>
    <TextInput {...p} accessibilityLabel={label} style={s.input} placeholderTextColor={C.mute} />
  </View>
);
const Err = ({ text }: { text: string | null }) => text ? <Text style={s.err} accessibilityLiveRegion="polite">{text}</Text> : null;

export function SignIn({ close }: { close: () => void }) {
  const { sendCode, verifyCode, passwordSignIn } = useAccount();
  const [step, setStep] = useState<'email' | 'code' | 'password'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const run = async (f: () => Promise<string | null>, then?: () => void) => {
    setBusy(true); setErr(null);
    const e = await f();
    setBusy(false);
    if (e) setErr(e); else then?.();
  };
  const okEmail = /^\S+@\S+\.\S+$/.test(email.trim());
  const go = (to: typeof step) => { setErr(null); setCode(''); setStep(to); };

  return (
    <Screen>
      <View style={{ alignItems: 'center', marginTop: 10 }}>
        <Image source={require('../../assets/logo.png')} style={{ width: 90, height: 96 }} accessibilityIgnoresInvertColors />
      </View>
      {step === 'code' ? <>
        <H1 style={s.h}>Check your email</H1>
        <T mute style={s.c}>We sent a code to {email.trim()}. If you don’t see it in a minute, look in your spam folder.</T>
        <Card>
          <Field label="Code" value={code} onChangeText={t => setCode(t.replace(/\D/g, ''))} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" maxLength={10} autoFocus />
          <Err text={err} />
          <Btn title={busy ? 'Checking…' : 'Sign in'} disabled={busy || code.length < 6} onPress={() => run(() => verifyCode(email, code), close)} style={{ marginTop: 14 }} />
          <Btn kind="link" title="Send a new code" disabled={busy} onPress={() => run(() => sendCode(email))} />
          <Btn kind="link" title="Use a different email" disabled={busy} onPress={() => go('email')} />
        </Card>
      </> : <>
        <H1 style={s.h}>Sign in or create your account</H1>
        <T mute style={s.c}>{step === 'email' ? 'Enter your email and we’ll send you a code. No password to remember.' : 'For accounts that were given a password.'}</T>
        <Card>
          <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" />
          {step === 'password' && <Field label="Password" value={code} onChangeText={setCode} secureTextEntry autoCapitalize="none" autoComplete="current-password" />}
          <Err text={err} />
          {step === 'email'
            ? <Btn title={busy ? 'Sending…' : 'Email me a code'} disabled={busy || !okEmail} onPress={() => run(() => sendCode(email), () => go('code'))} style={{ marginTop: 14 }} />
            : <Btn title={busy ? 'Checking…' : 'Sign in'} disabled={busy || !okEmail || !code} onPress={() => run(() => passwordSignIn(email, code), close)} style={{ marginTop: 14 }} />}
          <Btn kind="link" title={step === 'email' ? 'Sign in with a password instead' : 'Email me a code instead'} disabled={busy} onPress={() => go(step === 'email' ? 'password' : 'email')} />
        </Card>
        <T small mute style={{ marginTop: 14 }}>Your account saves your progress so it follows you to a new phone. Your instructor can see your name, email, answers and scores, and uses them to help you and to decide which videos to make.</T>
        <Btn kind="link" title="Skip for now" onPress={close} style={{ alignItems: 'center', marginTop: 6 }} />
      </>}
    </Screen>
  );
}

const LEVELS: { id: Level; text: string }[] = [{ id: 'EMT', text: 'EMT' }, { id: 'AEMT', text: 'Advanced EMT' }, { id: 'Paramedic', text: 'Paramedic' }];
export function LevelPicker({ value, onChange }: { value: Level | null; onChange: (l: Level) => void }) {
  return <View style={s.chips}>{LEVELS.map(l => <Chip key={l.id} on={value === l.id} text={l.text} onPress={() => onChange(l.id)} />)}</View>;
}

export function Profile() {
  const { saveProfile, level, levelLocked } = useAccount();
  const [name, setName] = useState('');
  const [lvl, setLvl] = useState<Level | null>(levelLocked ? level : null);
  return (
    <Screen>
      <H1 style={{ marginTop: 20 }}>Welcome</H1>
      <T mute>Two quick things so your instructor knows who you are and the app gives you the right questions.</T>
      <Card>
        <Field label="Your name" value={name} onChangeText={setName} autoComplete="name" maxLength={80} />
        {!levelLocked && <>
          <Text style={[s.label, { marginTop: 18 }]}>What are you studying for?</Text>
          <LevelPicker value={lvl} onChange={setLvl} />
        </>}
        <Btn title="Start studying" disabled={!name.trim() || !lvl} onPress={() => saveProfile(levelLocked ? { name: name.trim() } : { name: name.trim(), level: lvl! })} style={{ marginTop: 20 }} />
      </Card>
    </Screen>
  );
}

const s = StyleSheet.create({
  h: { textAlign: 'center', marginTop: 12, fontSize: 26 },
  c: { textAlign: 'center' },
  label: { color: C.ink, fontWeight: '700', marginBottom: 6 },
  input: { minHeight: 48, borderWidth: 2, borderColor: C.line, borderRadius: 8, paddingHorizontal: 12, color: C.ink, fontSize: 18 },
  err: { color: C.bad, fontSize: 15, marginTop: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
