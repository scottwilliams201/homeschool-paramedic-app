import { Linking } from 'react-native';
import { CONFIG } from './config';

// Sends a topic request. Uses the requests endpoint when one is set up, otherwise opens an email to Scott.
export async function sendRequest(topic: string, note: string): Promise<'sent' | 'email' | 'failed'> {
  if (CONFIG.requestsUrl) {
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (CONFIG.requestsKey) { headers.apikey = CONFIG.requestsKey; headers.Authorization = 'Bearer ' + CONFIG.requestsKey; }
      const r = await fetch(CONFIG.requestsUrl, { method: 'POST', headers, body: JSON.stringify({ topic, note: note.slice(0, 500) }) });
      if (r.ok) return 'sent';
    } catch {}
  }
  const url = `mailto:${CONFIG.supportEmail}?subject=${encodeURIComponent('Video request: ' + topic)}&body=${encodeURIComponent(note || '')}`;
  try { await Linking.openURL(url); return 'email'; } catch { return 'failed'; }
}

const email = (subject: string, body: string) => {
  Linking.openURL(`mailto:${CONFIG.supportEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`).catch(() => {});
};
export const emailReport = (id: string, stem: string) => email('Question report ' + id, 'Question: ' + stem + '\n\nWhat looks wrong:\n');
export const emailFeedback = () => email('App feedback', '');
