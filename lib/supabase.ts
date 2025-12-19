import { createClient, SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL || '';
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '';

// Create a client - use placeholder if env vars are missing (won't crash app)
let supabase: SupabaseClient;

try {
  if (!supabaseUrl || !supabaseAnonKey || supabaseUrl.includes('placeholder')) {
    console.warn('⚠️ Supabase not configured. App will work but database features will be disabled.');
    // Create a mock client that won't crash
    supabase = createClient('https://placeholder.supabase.co', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBsYWNlaG9sZGVyIiwicm9sZSI6ImFub24ifQ.placeholder');
  } else {
    supabase = createClient(supabaseUrl, supabaseAnonKey);
    console.log('✅ Supabase client initialized');
  }
} catch (error: any) {
  console.error('❌ Error initializing Supabase:', error?.message || error);
  // Fallback to placeholder - app won't crash
  try {
    supabase = createClient('https://placeholder.supabase.co', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBsYWNlaG9sZGVyIiwicm9sZSI6ImFub24ifQ.placeholder');
  } catch (fallbackError) {
    console.error('❌ Critical: Could not create fallback Supabase client');
    // Create a minimal client that won't crash
    supabase = createClient('https://example.supabase.co', 'example-key');
  }
}

export { supabase };

