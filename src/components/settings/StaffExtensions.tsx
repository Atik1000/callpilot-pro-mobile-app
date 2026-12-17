import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { apiRequest } from '../../services/api';
import { spacing } from '../../theme';
import { AppButton } from '../ui/AppButton';
import { AppText } from '../ui/AppText';

type Directory = { can_manage: boolean; results: { user_id: number; name: string; extension: string | null; enabled: boolean }[] };
export function StaffExtensions() {
  const [data, setData] = useState<Directory | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    void apiRequest<Directory>('/voice/api/extensions/').then(value => { if (active) setData(value); })
      .catch(failure => { if (active) setError(failure.message); });
    return () => { active = false; };
  }, []);
  const assign = async () => {
    setBusy(true); setError('');
    try { setData(await apiRequest<Directory>('/voice/api/extensions/', { method: 'POST', body: { assign_missing: true } })); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not assign extensions.'); }
    finally { setBusy(false); }
  };
  return <View style={{ gap: spacing.sm }}>
    <AppText variant="cardTitle">Staff extensions</AppText>
    <AppText variant="supporting">Each staff member keeps the same internal extension on mobile and desktop.</AppText>
    {data?.results.map(row => <AppText key={row.user_id}>{row.name} · {row.extension || 'Unassigned'}{row.extension && !row.enabled ? ' · Disabled' : ''}</AppText>)}
    {!!error && <AppText accessibilityRole="alert">{error}</AppText>}
    {data?.can_manage && <AppButton variant="secondary" label={busy ? 'Assigning…' : 'Assign missing extensions'} disabled={busy} onPress={() => void assign()} />}
  </View>;
}
