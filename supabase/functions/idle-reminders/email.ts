const CANCEL: Record<string, [string, string]> = {
  APP_STORE: ['the App Store', 'https://apps.apple.com/account/subscriptions'],
  PLAY_STORE: ['Google Play', 'https://play.google.com/store/account/subscriptions'],
};

export function reminder(s: { name: string; store: string | null; last_seen_at: string }) {
  const first = s.name.trim().split(/\s+/)[0];
  const when = new Date(s.last_seen_at).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'America/Chicago' });
  const known = CANCEL[s.store ?? ''];
  const links = (known ? [known] : Object.values(CANCEL)).map(([n, u]) => `Cancel through ${n}: ${u}`).join('\n');
  return {
    subject: 'Are you still using Homeschool Paramedic?',
    text: `Hi${first ? ' ' + first : ''},

You haven't opened Homeschool Paramedic since ${when}, and your subscription is still renewing. We don't want you paying for something you're not using.

If you're done, or you passed your exam (congratulations!), you can cancel in about a minute:
${links}

If you're still studying, you don't need to do anything. Your progress is saved, and you can pick up where you left off.

Questions? Just reply to this email.

Homeschool Paramedic
`,
  };
}
