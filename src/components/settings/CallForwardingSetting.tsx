import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  CallForwarding,
  callForwardingService,
  isE164,
  normalizeForwardingNumber,
} from '../../services/callForwardingService';
import { colors, spacing } from '../../theme';
import { AppButton } from '../ui/AppButton';
import { AppInput } from '../ui/AppInput';
import { AppText } from '../ui/AppText';
import { ToggleRow } from '../ui/ToggleRow';

const TITLE = 'If the app does not answer, ring my mobile number';
const NUMBER_ERROR = 'Enter the full number with country code, for example +447911123456.';

/** Off by default. Applies to normal phone calls only; WhatsApp calls go to voicemail. */
export function CallForwardingSetting() {
  const [saved, setSaved] = useState<CallForwarding | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [number, setNumber] = useState('');
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const apply = (value: CallForwarding) => {
    setSaved(value);
    setEnabled(value.enabled);
    setNumber(value.number);
  };

  const fetchSetting = useCallback(() => {
    callForwardingService.get().then(apply).catch(() => setLoadFailed(true));
  }, []);

  useEffect(() => {
    fetchSetting();
  }, [fetchSetting]);

  const retry = () => {
    setLoadFailed(false);
    fetchSetting();
  };

  const save = async (nextEnabled: boolean) => {
    const normalized = normalizeForwardingNumber(number);
    if (nextEnabled && !isE164(normalized)) {
      setError(NUMBER_ERROR);
      return;
    }
    setSaving(true);
    setError('');
    try {
      apply(await callForwardingService.save(nextEnabled, normalized));
    } catch (failure) {
      // Keep what the server last confirmed; never show a setting that was not saved.
      setEnabled(saved?.enabled ?? false);
      setError(failure instanceof Error ? failure.message : 'Could not save this setting. Try again.');
    } finally {
      setSaving(false);
    }
  };

  const toggle = () => {
    if (saving || !saved) return;
    const next = !enabled;
    setEnabled(next);
    setError('');
    // Switching off, or on with a usable number, saves at once. Otherwise the
    // number field opens and nothing is saved until a valid number is entered.
    if (!next || isE164(normalizeForwardingNumber(number))) void save(next);
  };

  if (loadFailed) {
    return (
      <View style={styles.block}>
        <AppText variant="cardTitle">{TITLE}</AppText>
        <AppText variant="supporting" color={colors.textSecondary}>
          Could not load this setting. Check your connection.
        </AppText>
        <AppButton label="Try again" variant="secondary" compact onPress={retry} />
      </View>
    );
  }

  const normalized = normalizeForwardingNumber(number);
  const dirty = saved !== null && (enabled !== saved.enabled || normalized !== saved.number);
  const subtitle = saved
    ? `Rings your mobile for up to ${saved.forwardingTimeoutSeconds} seconds after the app has rung for ${saved.ringWindowSeconds} seconds. Normal phone calls only, not WhatsApp.`
    : 'Loading…';

  return (
    <View style={styles.block}>
      <ToggleRow title={TITLE} subtitle={subtitle} value={enabled} onToggle={toggle} />
      {saved && enabled ? (
        <>
          <AppInput
            label="Mobile number"
            accessibilityLabel="Mobile number to ring"
            placeholder="+447911123456"
            keyboardType="phone-pad"
            autoComplete="tel"
            value={number}
            editable={!saving}
            onChangeText={(value) => {
              setNumber(value);
              setError('');
            }}
            error={error || undefined}
          />
          <AppText variant="supporting" color={colors.textSecondary}>
            {saved.costNotice}
          </AppText>
          {dirty ? (
            <AppButton
              label="Save mobile number"
              loading={saving}
              disabled={saving}
              onPress={() => void save(true)}
            />
          ) : null}
        </>
      ) : error ? (
        <AppText variant="caption" color={colors.error}>
          {error}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: {
    gap: spacing.md,
  },
});
