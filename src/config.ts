import Constants from 'expo-constants';

// Settings that change without a code change live in app.json under "extra".
const extra = (Constants.expoConfig?.extra ?? {}) as Record<string, string | undefined>;

export const CONFIG = {
  brand: 'Homeschool Paramedic',
  supportEmail: extra.supportEmail || 'support@homeschoolparamedic.com',
  privacyUrl: extra.privacyUrl || 'https://homeschoolparamedic.com/privacy.html',
  termsUrl: extra.termsUrl || 'https://homeschoolparamedic.com/terms.html',
  // JSON file Scott edits to link videos: {"Topic title": {"url": "...", "title": "..."}}
  videosUrl: extra.videosUrl || '',
  // Optional endpoint that receives topic requests as JSON (POST). Falls back to email.
  requestsUrl: extra.requestsUrl || '',
  requestsKey: extra.requestsKey || '',
  // Student accounts and progress (Supabase). Blank = the app works without accounts. The key is the public one.
  supabaseUrl: extra.supabaseUrl || '',
  supabaseKey: extra.supabaseKey || '',
  revenueCatIosKey: extra.revenueCatIosKey || '',
  revenueCatAndroidKey: extra.revenueCatAndroidKey || '',
  entitlement: 'pro',
  freeDiagnosticSize: 20,
};
