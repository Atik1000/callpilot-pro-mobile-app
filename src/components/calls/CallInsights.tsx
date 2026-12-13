import { useQuery } from '@tanstack/react-query';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { callExtrasService } from '../../services/callExtrasService';
import { colors, fontFamily, spacing } from '../../theme';
import { formatListTime } from '../../utils/formatTime';
import { AppText } from '../ui/AppText';

interface CallInsightsProps {
  /** Server call uid; nothing is shown without it. */
  callUid: string | null;
  /** Live text only once the call is connected. */
  connected: boolean;
}

/**
 * In-call context and live text (guide section 13): last contact and open
 * jobs from calls/UID/context/, and the latest live lines from
 * calls/UID/live/, polled every 2 s while this screen is visible. Polling
 * stops when the call ends (the component unmounts).
 */
export function CallInsights({ callUid, connected }: CallInsightsProps) {
  const { data: context } = useQuery({
    queryKey: ['call-context', callUid],
    queryFn: () => callExtrasService.context(callUid as string),
    enabled: Boolean(callUid),
    staleTime: 60 * 1000,
    retry: false,
  });
  const { data: live } = useQuery({
    queryKey: ['call-live', callUid],
    queryFn: () => callExtrasService.liveText(callUid as string),
    enabled: Boolean(callUid) && connected,
    refetchInterval: (q) => (q.state.data?.state === 'unavailable' ? false : 2000),
    retry: false,
  });

  if (!callUid) return null;

  const facts: string[] = [];
  if (context?.crm_status) facts.push(context.crm_status);
  if (context?.last_contact_at) facts.push(`Last contact ${formatListTime(context.last_contact_at)}`);
  if (context?.open_jobs?.length) facts.push(`${context.open_jobs.length} open job${context.open_jobs.length === 1 ? '' : 's'}`);
  const warning = context?.contact?.warning;

  const lines = (live?.segments ?? []).slice(-2).map((s) => s.text);
  if (live?.partial) lines.push(live.partial);
  const showLive = live && live.state !== 'unavailable' && (lines.length > 0 || live.privacy_paused);

  if (!facts.length && !warning && !showLive) return null;

  return (
    <View style={styles.card} accessibilityLiveRegion="polite">
      {warning ? (
        <AppText style={styles.warning} color={colors.redText}>
          {warning}
        </AppText>
      ) : null}
      {facts.length ? (
        <AppText variant="supporting" color={colors.headerText} numberOfLines={1}>
          {facts.join(' · ')}
        </AppText>
      ) : null}
      {showLive ? (
        <View style={styles.live}>
          <AppText variant="caption" color={colors.textMuted}>
            {live.privacy_paused ? 'LIVE TEXT PAUSED' : 'LIVE TEXT'}
          </AppText>
          {!live.privacy_paused
            ? lines.map((line, i) => (
                <AppText key={i} variant="supporting" color={colors.headerText} numberOfLines={2}>
                  {line}
                </AppText>
              ))
            : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: spacing.xl,
    padding: spacing.md,
    borderRadius: 14,
    backgroundColor: colors.headerControl,
    gap: spacing.xs,
  },
  warning: { fontFamily: fontFamily.bold, fontSize: 13 },
  live: { gap: 2, marginTop: spacing.xs },
});
