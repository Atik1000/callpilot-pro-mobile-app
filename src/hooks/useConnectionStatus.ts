import NetInfo from '@react-native-community/netinfo';
import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { useCallStore } from '../store/callStore';
import { connectionKindOf, shouldReconnect, type ConnectionKind } from '../utils/connection';

/**
 * The phone's own internet connection (Wi-Fi, 4G / 5G or Ethernet). There is
 * no Wi-Fi setting in the app: whatever the phone uses, calls use.
 */
export const useConnectionStore = create<{ kind: ConnectionKind | null }>(() => ({ kind: null }));

/**
 * Started once from the root layout while the app is running. Not a
 * background service: it is a plain listener that stops with the app.
 * When the connection returns or switches Wi-Fi <-> 4G / 5G, the business
 * line reconnects at once instead of waiting for its retry timer. A live call
 * is carried across the switch by the Telnyx SDK itself.
 */
export function startConnectionWatcher(): () => void {
  return NetInfo.addEventListener((state) => {
    const previous = useConnectionStore.getState().kind;
    const next = connectionKindOf(state);
    if (next === previous) return;
    useConnectionStore.setState({ kind: next });
    if (shouldReconnect(previous, next)) useCallStore.getState().reconnectVoip();
  });
}

export function useConnectionKind(): ConnectionKind | null {
  return useConnectionStore((s) => s.kind);
}

/** For screens that mount before the watcher's first event. */
export function useInitialConnection(): void {
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (done || useConnectionStore.getState().kind) return;
    void NetInfo.fetch().then((state) => {
      if (!useConnectionStore.getState().kind) {
        useConnectionStore.setState({ kind: connectionKindOf(state) });
      }
      setDone(true);
    });
  }, [done]);
}
