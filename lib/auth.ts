import { supabase } from './supabase';
import AsyncStorage from '@react-native-async-storage/async-storage';

const USER_ID_STORAGE_KEY = 'salem2_user_id';
const USER_SESSION_KEY = 'salem2_user_session';

// Get current user ID - try to reuse existing user if available
export const getCurrentUserId = async (): Promise<string | null> => {
  try {
    // First, try to get existing user from Supabase session
    const { data: { session }, error: sessionError } = await supabase.auth.getSession();
    
    if (!sessionError && session?.user?.id) {
      // Save user ID and session for future use
      await AsyncStorage.setItem(USER_ID_STORAGE_KEY, session.user.id);
      await AsyncStorage.setItem(USER_SESSION_KEY, JSON.stringify(session));
      console.log('Using active session for user:', session.user.id.substring(0, 8) + '...');
      return session.user.id;
    }

    // If no active session, try to restore from saved session
    const savedSession = await AsyncStorage.getItem(USER_SESSION_KEY);
    if (savedSession) {
      try {
        const sessionData = JSON.parse(savedSession);
        // Try to set the session
        const { data: { session: restoredSession }, error: restoreError } = await supabase.auth.setSession({
          access_token: sessionData.access_token,
          refresh_token: sessionData.refresh_token,
        });

        if (!restoreError && restoredSession?.user?.id) {
          console.log('Restored session for user:', restoredSession.user.id.substring(0, 8) + '...');
          await AsyncStorage.setItem(USER_ID_STORAGE_KEY, restoredSession.user.id);
          await AsyncStorage.setItem(USER_SESSION_KEY, JSON.stringify(restoredSession));
          return restoredSession.user.id;
        }
      } catch (parseError) {
        console.log('Failed to restore session, will create new one');
      }
    }

    // If no saved session, try saved user ID
    const savedUserId = await AsyncStorage.getItem(USER_ID_STORAGE_KEY);
    if (savedUserId) {
      console.log('Found saved user ID:', savedUserId.substring(0, 8) + '...');
      // Try to get user info - if it fails, we'll create new user
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (!userError && user?.id === savedUserId) {
        console.log('Verified saved user ID');
        return savedUserId;
      }
    }

    console.log('No user session found');
    return null;
  } catch (error: any) {
    console.error('Error getting user:', error?.message || error);
    return null;
  }
};

// Sign in anonymously for testing (or use proper auth)
export const signInAnonymously = async (): Promise<string | null> => {
  try {
    // First check if we already have an active session
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.user?.id) {
      console.log('Already have active session:', session.user.id.substring(0, 8) + '...');
      await AsyncStorage.setItem(USER_ID_STORAGE_KEY, session.user.id);
      await AsyncStorage.setItem(USER_SESSION_KEY, JSON.stringify(session));
      return session.user.id;
    }

    // Check if we have a saved user ID
    const savedUserId = await AsyncStorage.getItem(USER_ID_STORAGE_KEY);
    if (savedUserId) {
      console.log('Attempting to restore session for saved user:', savedUserId.substring(0, 8) + '...');
      
      // Try to restore session
      const savedSession = await AsyncStorage.getItem(USER_SESSION_KEY);
      if (savedSession) {
        try {
          const sessionData = JSON.parse(savedSession);
          const { data: { session: restoredSession }, error: restoreError } = await supabase.auth.setSession({
            access_token: sessionData.access_token,
            refresh_token: sessionData.refresh_token,
          });

          if (!restoreError && restoredSession?.user?.id === savedUserId) {
            console.log('Successfully restored session');
            await AsyncStorage.setItem(USER_SESSION_KEY, JSON.stringify(restoredSession));
            return savedUserId;
          }
        } catch (parseError) {
          console.log('Failed to restore session, creating new one');
        }
      }
    }

    // If all else fails, create new anonymous user
    console.log('Creating new anonymous user...');
    const { data, error } = await supabase.auth.signInAnonymously();
    if (error) {
      console.error('Anonymous sign-in error:', error.message);
      throw error;
    }
    
    const userId = data.user?.id || null;
    if (userId && data.session) {
      // Save user ID and session for future use
      await AsyncStorage.setItem(USER_ID_STORAGE_KEY, userId);
      await AsyncStorage.setItem(USER_SESSION_KEY, JSON.stringify(data.session));
      console.log('Anonymous sign-in successful:', userId.substring(0, 8) + '...');
    }
    
    return userId;
  } catch (error: any) {
    console.error('Error signing in anonymously:', error?.message || error);
    return null;
  }
};

