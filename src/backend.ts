import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { CONFIG } from './config';

// null when accounts are not set up yet; the app then keeps everything on the phone.
export const backend: SupabaseClient | null = CONFIG.supabaseUrl && CONFIG.supabaseKey
  ? createClient(CONFIG.supabaseUrl, CONFIG.supabaseKey, { auth: { storage: AsyncStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } })
  : null;
