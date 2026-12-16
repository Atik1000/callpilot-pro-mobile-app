import { useRouter } from 'expo-router';
import {
  ArrowRight,
  Database,
  Grip,
  Mic,
  MicOff,
  Pause,
  Pencil,
  Volume2,
  PhoneOff,
} from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CallControlButton } from '../components/calls/CallControlButton';
import { CallInsights } from '../components/calls/CallInsights';
import { PoorConnectionBanner } from '../components/calls/PoorConnectionBanner';
import { DialPad } from '../components/calls/DialPad';
import { AppButton } from '../components/ui/AppButton';
import { AppText } from '../components/ui/AppText';
import { Avatar } from '../components/ui/Avatar';
import { popIn, PressableScale, PulsingDot, rise } from '../components/ui/motion';
import { useContact } from '../hooks/useContacts';
import { callService, type StaffExtension, type TransferSession } from '../services/callService';
import { isExpoGo } from '../services/voipService';
import { useCallStore } from '../store/callStore';
import { colors, fontFamily, radius, spacing } from '../theme';
import { formatCallTimer } from '../utils/formatTime';

export default function ActiveCallScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const activeCall = useCallStore((s) => s.activeCall);
  const isMuted = useCallStore((s) => s.isMuted);
  const isOnHold = useCallStore((s) => s.isOnHold);
  const isSpeakerOn = useCallStore((s) => s.isSpeakerOn);
  const callPhase = useCallStore((s) => s.callPhase);
  const isLiveCall = useCallStore((s) => s.isLiveCall);
  const activeServerCallUid = useCallStore((s) => s.activeServerCallUid);
  const { toggleMute, toggleHold, toggleSpeaker, addCallNote, endCall, sendDtmf } =
    useCallStore();

  const contact = useContact(activeCall?.contactId);


  const [elapsed, setElapsed] = useState(0);
  const [keypadOpen, setKeypadOpen] = useState(false);
  const [dtmf, setDtmf] = useState('');
  const [transferOpen, setTransferOpen] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [staff, setStaff] = useState<StaffExtension[]>([]);
  const [transferMode, setTransferMode] = useState<'blind' | 'consult'>('consult');
  const [transfer, setTransfer] = useState<TransferSession | null>(null);
  const [transferBusy, setTransferBusy] = useState(false);
  const [transferError, setTransferError] = useState('');
  const [outsideNumber, setOutsideNumber] = useState('');
  const [transferredTo, setTransferredTo] = useState<string | null>(null);

  useEffect(() => {
    if (!activeCall) return;
    const update = () =>
      setElapsed(Math.floor((Date.now() - activeCall.startedAt) / 1000));
    update();
    const t = setInterval(update, 1000);
    return () => clearInterval(t);
  }, [activeCall]);

  // After a call ends, ask for the outcome; otherwise just leave this screen.
  useEffect(() => {
    if (activeCall) return;
    if (transfer && !['recalled', 'ended'].includes(transfer.status)) {
      useCallStore.getState().clearLastEndedCall();
      router.replace('/(tabs)/calls');
      return;
    }
    const ended = useCallStore.getState().lastEndedCall;
    if (ended && Date.now() - ended.endedAt < 10000) {
      router.replace('/call-outcome');
    } else if (router.canGoBack()) router.back();
    else router.replace('/(tabs)/calls');
  }, [activeCall, router, transfer]);

  useEffect(() => {
    if (!transferOpen) return;
    let cancelled = false;
    void callService.colleagues().then(value => { if (!cancelled) setStaff(value); })
      .catch(error => { if (!cancelled) setTransferError(error.message); });
    return () => { cancelled = true; };
  }, [transferOpen]);

  const transferUid = transfer?.uid, transferStatus = transfer?.status;
  useEffect(() => {
    if (!transferUid || ['completed', 'recalled', 'ended'].includes(transferStatus || '')) return;
    let cancelled = false, busy = false;
    const poll = async () => {
      if (busy) return; busy = true;
      try {
        const next = await callService.transferState(transferUid);
        if (!cancelled) { setTransfer(next); setTransferError(''); if (['recalled', 'ended'].includes(next.status)) setTransferredTo(null); }
      } catch (error) { if (!cancelled) setTransferError(error instanceof Error ? error.message : 'Check transfer status.'); }
      finally { busy = false; }
    };
    const timer = setInterval(() => { void poll(); }, 1500);
    return () => { cancelled = true; clearInterval(timer); };
  }, [transferUid, transferStatus]);

  const beginTransfer = async (target: { extension_uid?: string; number?: string }, label: string) => {
    if (transferBusy) return;
    setTransferBusy(true); setTransferError('');
    try { setTransfer(await callService.beginTransfer(target, transferMode)); setTransferredTo(label); }
    catch (error) { setTransferError(error instanceof Error ? error.message : 'Transfer could not start.'); }
    finally { setTransferBusy(false); }
  };
  const controlTransfer = async (action: 'complete' | 'cancel') => {
    if (!transfer || transferBusy) return;
    setTransferBusy(true); setTransferError('');
    try { setTransfer(await callService.transferControl(transfer.uid, action)); }
    catch (error) { setTransferError(error instanceof Error ? error.message : 'Check transfer status.'); }
    finally { setTransferBusy(false); }
  };

  if (!activeCall) return <View style={styles.root} />;

  const handleEnd = () => {
    endCall();
    // The effect above navigates away once activeCall clears.
  };

  const handleSaveNote = () => {
    if (noteText.trim()) addCallNote(noteText.trim());
    setNoteText('');
    setNoteOpen(false);
  };

  // Live calls show the Telnyx phase until connected; the timer starts then.
  const phaseLabel =
    callPhase === 'dialing'
      ? 'Calling…'
      : callPhase === 'ringing'
        ? 'Ringing…'
        : callPhase === 'connecting'
          ? 'Connecting…'
          : null;
  const statusLine = [
    'Business line',
    isLiveCall && phaseLabel ? phaseLabel : formatCallTimer(elapsed),
    ...(isOnHold ? ['On hold'] : []),
    ...(activeCall.isRecording ? ['Recording'] : []),
  ].join(' · ');

  return (
    <View style={[styles.root, { paddingTop: insets.top + spacing.xl }]}>
      {/* Status */}
      <Animated.View entering={FadeIn.duration(350)} style={styles.statusRow}>
        <PulsingDot color={colors.secondary} size={8} duration={1300} />
        <AppText variant="supporting" color={colors.headerText}>
          {statusLine}
        </AppText>
      </Animated.View>

      <View style={styles.poorBanner}>
        <PoorConnectionBanner />
      </View>

      {/* Caller */}
      <View style={styles.caller}>
        <Animated.View entering={popIn(40)}>
          <Animated.View style={styles.avatarRing}>
            <Avatar
              name={activeCall.displayName}
              size={96}
              backgroundColor={colors.avatarBg}
              textColor={colors.onAccent}
            />
          </Animated.View>
        </Animated.View>
        <Animated.View entering={rise(90)} style={styles.callerTexts}>
          <AppText style={styles.callerName} color={colors.headerText}>
            {transferredTo ? `Transferring to ${transferredTo}…` : activeCall.displayName}
          </AppText>
          <AppText variant="body" color={colors.headerTextSecondary}>
            {activeCall.displaySubtitle}
          </AppText>
        </Animated.View>
      </View>

      {/* ATS card */}
      {contact?.atsId ? (
        <Animated.View
          entering={rise(130)}
          style={styles.atsCard}
        >
          <View style={styles.atsIcon}>
            <Database size={20} color={colors.secondary} />
          </View>
          <View style={styles.atsTexts}>
            <AppText variant="cardTitle">ATS record open</AppText>
            <AppText variant="supporting" color={colors.textSecondary} numberOfLines={1}>
              Open jobs: {contact.openJobs ?? 0}
              {contact.lastContact
                ? ` · Last contact: ${new Date(contact.lastContact).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`
                : ''}
            </AppText>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`View ATS record for ${contact.name}`}
            onPress={() =>
              router.push({ pathname: '/contact/[id]', params: { id: contact.id } })
            }
            hitSlop={8}
          >
            <AppText variant="bodyMedium" style={styles.viewLink}>
              View
            </AppText>
          </Pressable>
        </Animated.View>
      ) : null}

      {/* Server context + live text (mobile API) */}
      <CallInsights callUid={activeServerCallUid} connected={!isLiveCall || callPhase === 'active' || callPhase === 'held'} />

      {/* Controls */}
      <View style={styles.controls}>
        <Animated.View
          entering={rise(170)}
          style={styles.controlRow}
        >
          <CallControlButton
            icon={
              isMuted ? (
                <MicOff size={22} color="#FFFFFF" />
              ) : (
                <Mic size={22} color="#FFFFFF" />
              )
            }
            label="Mute"
            active={isMuted}
            onPress={toggleMute}
          />
          <CallControlButton
            icon={<Grip size={22} color="#FFFFFF" />}
            label="Keypad"
            onPress={() => setKeypadOpen(true)}
          />
          <CallControlButton
            icon={<Volume2 size={22} color="#FFFFFF" />}
            label="Speaker"
            active={isSpeakerOn}
            onPress={
              isExpoGo && isLiveCall
                ? () =>
                    Alert.alert(
                      'Speaker',
                      'Switching to loudspeaker needs the installed CallPilot app. In Expo Go, iOS picks the audio output — use the volume buttons, or Control Center to choose a device.',
                    )
                : toggleSpeaker
            }
          />
        </Animated.View>
        <Animated.View
          entering={rise(210)}
          style={styles.controlRow}
        >
          <CallControlButton
            icon={<Pause size={22} color="#FFFFFF" />}
            label="Hold"
            active={isOnHold}
            onPress={toggleHold}
          />
          <CallControlButton
            icon={<ArrowRight size={22} color="#FFFFFF" />}
            label="Transfer"
            onPress={() => setTransferOpen(true)}
          />
          <CallControlButton
            icon={<Pencil size={22} color="#FFFFFF" />}
            label="Note"
            onPress={() => setNoteOpen(true)}
          />
        </Animated.View>
      </View>

      {/* End call */}
      <View style={[styles.endRow, { paddingBottom: insets.bottom + spacing.xxl }]}>
        <Animated.View entering={popIn(250)}>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="End call"
            onPress={handleEnd}
            scaleTo={0.85}
            style={styles.endButton}
          >
            <PhoneOff size={28} color={colors.onAccent} />
          </PressableScale>
        </Animated.View>
      </View>

      {/* In-call keypad overlay */}
      <Modal visible={keypadOpen} transparent animationType="slide" onRequestClose={() => setKeypadOpen(false)}>
        <View style={styles.sheetBackdrop}>
          <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.xl }]}>
            <AppText variant="cardTitle" align="center" style={styles.sheetTitle}>
              {dtmf || 'Keypad'}
            </AppText>
            <DialPad
              inCall
              onDigit={(d) => {
                sendDtmf(d);
                setDtmf((v) => (v + d).slice(-20));
              }}
            />
            <AppButton
              label="Close"
              onPress={() => {
                setKeypadOpen(false);
                setDtmf('');
              }}
              variant="secondary"
              fullWidth
            />
          </View>
        </View>
      </Modal>

      <Modal visible={transferOpen} transparent animationType="slide" onRequestClose={() => setTransferOpen(false)}>
        <View style={styles.sheetBackdrop}>
          <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.xl, maxHeight: '85%' }]}><ScrollView contentContainerStyle={{ gap: spacing.sm }}>
            <AppText variant="cardTitle">Transfer call</AppText>
            <AppText variant="supporting">The caller stays with you until the destination answers. Unanswered transfers return to you.</AppText>
            {transfer && !['recalled', 'ended'].includes(transfer.status) ? <>
              <AppText>{transfer.target}</AppText>
              {!!transfer.detail && <AppText>{transfer.detail}</AppText>}
              {transfer.can_complete && <AppButton label="Complete transfer" disabled={transferBusy} onPress={() => void controlTransfer('complete')} />}
              {transfer.can_cancel && <AppButton label="Return to caller" variant="secondary" disabled={transferBusy} onPress={() => void controlTransfer('cancel')} />}
            </> : <>
              {!!transfer?.detail && <AppText>{transfer.detail}</AppText>}
              <AppButton label={transferMode === 'consult' ? '✓ Speak to colleague first' : 'Speak to colleague first'} variant="secondary" onPress={() => setTransferMode('consult')} />
              <AppButton label={transferMode === 'blind' ? '✓ Blind transfer' : 'Blind transfer'} variant="secondary" onPress={() => setTransferMode('blind')} />
              {staff.map(target => <Pressable key={target.uid} accessibilityRole="button"
                disabled={transferBusy || !isLiveCall} style={styles.transferRow}
                onPress={() => void beginTransfer({ extension_uid: target.uid }, target.name)}>
                <Avatar name={target.name} size={40} /><AppText>{target.name} · {target.extension}</AppText>
              </Pressable>)}
              <TextInput accessibilityLabel="Outside transfer number" value={outsideNumber} onChangeText={setOutsideNumber} placeholder="Or enter an outside number (+44…)" keyboardType="phone-pad" style={{ padding: spacing.md, color: colors.textPrimary }} />
              <AppButton label="Transfer to number" disabled={transferBusy || !isLiveCall || !outsideNumber.trim()} onPress={() => void beginTransfer({ number: outsideNumber.trim() }, outsideNumber)} />
            </>}
            {!!transferError && <AppText accessibilityRole="alert">{transferError}</AppText>}
            <AppButton label="Close" variant="secondary" onPress={() => setTransferOpen(false)} fullWidth />
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Call note */}
      <Modal visible={noteOpen} transparent animationType="slide" onRequestClose={() => setNoteOpen(false)}>
        <KeyboardAvoidingView
          style={styles.sheetBackdrop}
          behavior="padding"
        >
          <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.xl }]}>
            <AppText variant="cardTitle" style={styles.sheetTitle}>
              Call note
            </AppText>
            <TextInput
              value={noteText}
              onChangeText={setNoteText}
              placeholder="Saved to the call activity in the ATS"
              placeholderTextColor={colors.textMuted}
              multiline
              autoFocus
              style={styles.noteInput}
              accessibilityLabel="Call note"
            />
            <View style={styles.noteActions}>
              <AppButton
                label="Cancel"
                onPress={() => setNoteOpen(false)}
                variant="secondary"
                compact
                style={styles.noteAction}
              />
              <AppButton
                label="Save note"
                onPress={handleSaveNote}
                compact
                disabled={!noteText.trim()}
                style={styles.noteAction}
              />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.background,
  },
  poorBanner: {
    paddingHorizontal: spacing.lg,
    marginTop: spacing.md,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  caller: {
    alignItems: 'center',
    marginTop: spacing.xxl,
    gap: spacing.xs,
  },
  callerTexts: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  avatarRing: {
    marginBottom: spacing.md,
  },
  callerName: {
    fontFamily: fontFamily.bold,
    fontSize: 28,
    lineHeight: 34,
  },
  atsCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    marginHorizontal: spacing.lg,
    marginTop: spacing.xxl,
  },
  atsIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.sm,
    backgroundColor: colors.blueLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  atsTexts: {
    flex: 1,
    gap: 2,
  },
  viewLink: {
    textDecorationLine: 'underline',
  },
  controls: {
    flex: 1,
    justifyContent: 'center',
    gap: spacing.xxl,
  },
  controlRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.xl,
  },
  endRow: {
    alignItems: 'center',
  },
  endButton: {
    width: 74,
    height: 74,
    borderRadius: 37,
    backgroundColor: colors.red,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.75,
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  sheet: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: 430,
    backgroundColor: colors.background,
    borderTopLeftRadius: radius.xxl,
    borderTopRightRadius: radius.xxl,
    padding: spacing.xxl,
    gap: spacing.lg,
  },
  sheetTitle: {
    marginBottom: spacing.sm,
  },
  transferRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  noteInput: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    minHeight: 110,
    textAlignVertical: 'top',
    fontFamily: fontFamily.regular,
    fontSize: 15,
    color: colors.textPrimary,
  },
  noteActions: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  noteAction: {
    flex: 1,
  },
});
