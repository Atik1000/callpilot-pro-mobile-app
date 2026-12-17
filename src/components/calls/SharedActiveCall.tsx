import React, { useEffect, useState } from 'react';
import { AppState, View } from 'react-native';
import { apiRequest } from '../../services/api';
import { useCallStore } from '../../store/callStore';
import { spacing } from '../../theme';
import { AppButton } from '../ui/AppButton';
import { AppText } from '../ui/AppText';

export function SharedActiveCall() {
  const localCall = useCallStore(state => state.activeCall);
  const [call, setCall] = useState<{ uid: string; number: string } | null>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  useEffect(() => {
    let disposed = false, loading = false;
    const load = async () => {
      if (loading || AppState.currentState !== 'active') return;
      loading = true;
      try {
        const result = await apiRequest<{ call: { uid: string; number: string } | null }>('/voice/api/active/');
        if (!disposed) setCall(result.call);
      } catch { /* Keep the last confirmed call while reconnecting. */ }
      finally { loading = false; }
    };
    void load(); const timer = setInterval(() => { void load(); }, 3000);
    return () => { disposed = true; clearInterval(timer); };
  }, []);
  if (!call || localCall) return null;
  const end = async () => {
    setBusy(true); setError('');
    try { await apiRequest('/voice/api/active/', { method: 'POST', body: { call_uid: call.uid } }); setCall(null); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Call ending was not confirmed.'); }
    finally { setBusy(false); }
  };
  return <View style={{ padding: spacing.lg, gap: spacing.sm }}>
    <AppText>Call in progress on another device · {call.number}</AppText>
    <AppButton label={busy ? 'Ending…' : 'End call on all devices'} disabled={busy} onPress={() => void end()} />
    {!!error && <AppText accessibilityRole="alert">{error}</AppText>}
  </View>;
}
