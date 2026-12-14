import * as Crypto from 'expo-crypto';
import { File, Paths } from 'expo-file-system';
import { useFocusEffect } from 'expo-router';
import { clearSharedPayloads, getResolvedSharedPayloadsAsync, getSharedPayloads } from 'expo-sharing';
import { useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';

/**
 * Calls `onFile` with a photo or PDF that was shared into the app from another app (see +native-intent.ts).
 * expo-sharing's own hook isn't used: it throws while rendering in Expo Go on iOS, which can't receive shares.
 */
export function useSharedFile(onFile: (uri: string) => void, onUnreadable: () => void) {
  const handlers = useRef({ onFile, onUnreadable });
  useEffect(() => {
    handlers.current = { onFile, onUnreadable };
  });
  const busy = useRef(false);

  useFocusEffect(
    useCallback(() => {
      const check = async () => {
        if (busy.current) return;
        try {
          if (!getSharedPayloads().length) return;
        } catch {
          return; // Expo Go
        }
        busy.current = true;
        try {
          const uri = (await getResolvedSharedPayloadsAsync())[0]?.contentUri;
          if (!uri) throw new Error('Nothing readable was shared');
          // Kept as our own copy: the shared one is gone once the share is cleared, and a retry still needs it.
          const bytes = await new File(uri).bytes();
          const pdf = String.fromCharCode(...bytes.slice(0, 4)) === '%PDF';
          const copy = new File(Paths.cache, `${Crypto.randomUUID()}.${pdf ? 'pdf' : 'img'}`);
          copy.create();
          copy.write(bytes);
          handlers.current.onFile(copy.uri);
        } catch {
          handlers.current.onUnreadable();
        } finally {
          clearSharedPayloads();
          busy.current = false;
        }
      };
      void check();
      const sub = AppState.addEventListener('change', (s) => s === 'active' && void check());
      return () => sub.remove();
    }, []),
  );
}
