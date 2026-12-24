import React, { createContext, useCallback, useContext, useState } from 'react';
import { Modal, TextInput, StyleSheet } from 'react-native';
import { C } from './theme';
import { Screen, H1, T, Btn, Card } from './ui';
import { useAccount } from './account';
import { emailFeedback, emailReport } from './requests';
import { say } from './dialog';

type Ask = { kind: 'feedback' } | { kind: 'report'; id: string; stem: string };
const Ctx = createContext<(a: Ask) => void>(() => {});
// Opens the write-a-note sheet. Signed-out students get an email to the support address instead.
export const useFeedback = () => useContext(Ctx);

export function FeedbackProvider({ children }: { children: React.ReactNode }) {
  const { user, sendMessage } = useAccount();
  const [ask, setAsk] = useState<Ask | null>(null);
  const [text, setText] = useState('');
  const open = useCallback((a: Ask) => {
    if (!user) { if (a.kind === 'report') emailReport(a.id, a.stem); else emailFeedback(); return; }
    setText(''); setAsk(a);
  }, [user]);
  const send = () => {
    sendMessage(ask!.kind, ask!.kind === 'report' ? ask!.id : '', text.trim());
    setAsk(null);
    say('Thank you', 'Your note is on its way to your instructor.');
  };
  return (
    <Ctx.Provider value={open}>
      {children}
      <Modal visible={!!ask} animationType="slide" onRequestClose={() => setAsk(null)}>
        <Screen>
          <H1>{ask?.kind === 'report' ? 'Report this question' : 'How is it going?'}</H1>
          <T mute>{ask?.kind === 'report' ? ask.stem : 'What works, what doesn’t, what’s confusing, what’s missing? Honest notes help the most.'}</T>
          <Card>
            <TextInput value={text} onChangeText={setText} multiline maxLength={2000} autoFocus style={s.input} placeholderTextColor={C.mute}
              accessibilityLabel="Your note" placeholder={ask?.kind === 'report' ? 'What looks wrong?' : 'Your note'} />
            <Btn title="Send" disabled={!text.trim()} onPress={send} style={{ marginTop: 12 }} />
            <Btn kind="link" title="Cancel" onPress={() => setAsk(null)} style={{ alignItems: 'center' }} />
          </Card>
        </Screen>
      </Modal>
    </Ctx.Provider>
  );
}
const s = StyleSheet.create({
  input: { minHeight: 140, borderWidth: 2, borderColor: C.line, borderRadius: 8, padding: 10, color: C.ink, fontSize: 16, textAlignVertical: 'top' },
});
