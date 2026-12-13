import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { AlertCircle, Check } from 'lucide-react-native';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { ContactListItem } from '../../components/contacts/ContactListItem';
import { ScreenContainer } from '../../components/layout/ScreenContainer';
import { ScreenHeader } from '../../components/layout/ScreenHeader';
import { AppText } from '../../components/ui/AppText';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { LoadingState } from '../../components/ui/LoadingState';
import { useCommunications } from '../../hooks/useCommunications';
import { useContacts } from '../../hooks/useContacts';
import { canManage, useCapabilities } from '../../hooks/useCapabilities';
import { feedback } from '../../services/feedback';
import { contactService } from '../../services/contactService';
import { colors, fontFamily, spacing } from '../../theme';
import { Contact, ContactCategory } from '../../types';
import { displayName } from '../../utils/messageMeta';

type ContactsTab = 'all' | ContactCategory;

const TABS = [
  { key: 'all' as const, label: 'All' },
  { key: 'candidate' as const, label: 'Candidates' },
  { key: 'client' as const, label: 'Clients' },
  { key: 'supplier' as const, label: 'Suppliers' },
  { key: 'staff' as const, label: 'Staff' },
];

/** queued / running sync jobs are in progress (guide section 12). */
const isSyncActive = (status?: string) => status === 'queued' || status === 'running';

function normalise(text: string): string {
  return text.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
}

function matchesSearch(contact: Contact, q: string): boolean {
  const digits = q.replace(/[^\d]/g, '');
  const name = normalise(contact.name);
  return (
    name.includes(q) ||
    // "joh smi" matches "John Smith"
    q.split(/\s+/).every((word) => name.includes(word)) ||
    (digits.length >= 3 && contact.phone.replace(/[^\d]/g, '').includes(digits)) ||
    Boolean(contact.email && normalise(contact.email).includes(q)) ||
    Boolean(contact.company && normalise(contact.company).includes(q))
  );
}

interface LetterGroup {
  letter: string;
  contacts: Contact[];
}

function groupByLetter(contacts: Contact[]): LetterGroup[] {
  const groups = new Map<string, Contact[]>();
  for (const contact of contacts) {
    const words = displayName(contact.name).trim().split(/\s+/);
    const surname = words[words.length - 1] ?? contact.name;
    const letter = (surname[0] ?? '#').toUpperCase();
    const existing = groups.get(letter);
    if (existing) existing.push(contact);
    else groups.set(letter, [contact]);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([letter, list]) => ({
      letter,
      contacts: list.sort((a, b) => displayName(a.name).localeCompare(displayName(b.name))),
    }));
}

export default function ContactsScreen() {
  const router = useRouter();
  const [tab, setTab] = useState<ContactsTab>('all');
  const [search, setSearch] = useState('');

  // The whole ATS book is loaded (every page), so search filters instantly
  // as you type and the tab counts match the CRM / ATS.
  const { data: contacts, isLoading, isError, refetch } = useContacts();
  const { startCall, openConversation } = useCommunications();
  const queryClient = useQueryClient();
  const [syncing, setSyncing] = useState(false);

  // The server refreshes the directory in the background (every 6 hours);
  // admins can also start a full sync. Only an admin sees "Sync now".
  const capabilities = useCapabilities();
  const mayStartSync = canManage(capabilities);

  // Last/current ATS sync job; polled every 3 s only while queued/running.
  const { data: syncJob, refetch: refetchSync } = useQuery({
    queryKey: ['contact-sync'],
    queryFn: () => contactService.getSyncStatus(),
    refetchInterval: (q) => (isSyncActive(q.state.data?.status) ? 3000 : false),
  });
  // Real time of the last COMPLETED sync, from the mobile directory.
  const { data: directory, refetch: refetchDirectory } = useQuery({
    queryKey: ['contact-directory'],
    queryFn: () => contactService.getDirectoryInfo(),
  });

  // When a sync finishes, reload the directory and its counts once.
  const lastJobStatus = useRef(syncJob?.status);
  useEffect(() => {
    const before = lastJobStatus.current;
    lastJobStatus.current = syncJob?.status;
    if (isSyncActive(before) && syncJob?.status === 'completed') {
      feedback.refreshed();
      void queryClient.invalidateQueries({ queryKey: ['contacts'] });
      void refetchDirectory();
    }
  }, [syncJob?.status, queryClient, refetchDirectory]);

  const startSync = () => {
    if (!mayStartSync || syncing || isSyncActive(syncJob?.status)) return;
    setSyncing(true);
    void contactService
      .syncContacts()
      .then(() => refetchSync())
      .catch(() => undefined)
      .finally(() => setSyncing(false));
  };

  const filtered = useMemo(() => {
    let list = contacts ?? [];
    if (tab !== 'all') list = list.filter((c) => c.category === tab);
    const q = normalise(search.trim());
    if (!q) return list;
    return list.filter((c) => matchesSearch(c, q));
  }, [contacts, tab, search]);

  const groups = useMemo(() => groupByLetter(filtered), [filtered]);

  const openContact = (contact: Contact) =>
    router.push({ pathname: '/contact/[id]', params: { id: contact.id } });

  const header = (
    <ScreenHeader
      title="Contacts"
      showSearch
      searchPlaceholder="Search name, number or company"
      searchValue={search}
      onSearchChange={setSearch}
    />
  );

  const syncRunning = syncing || isSyncActive(syncJob?.status);
  const lastSyncedAt = directory?.lastSyncedAt ?? syncJob?.finished_at ?? null;
  const lastSync = lastSyncedAt
    ? new Date(lastSyncedAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
    : null;
  // Plain English only; the raw sync error is never shown.
  const syncText = syncRunning
    ? `Syncing with your CRM / ATS · ${syncJob?.processed ?? 0} processed`
    : syncJob?.status === 'failed' || syncJob?.error
      ? `Last sync did not finish${lastSync ? ` · last good sync ${lastSync}` : ''}`
      : lastSync
        ? `Last synced ${lastSync}`
        : 'Not synced yet';

  return (
    <ScreenContainer header={header} padded={false}>
      {isLoading ? (
        <LoadingState label="Loading contacts…" />
      ) : isError ? (
        <ErrorState description="Could not load your ATS contacts." onRetry={() => void refetch()} />
      ) : (
        <Animated.FlatList
          data={groups}
          keyExtractor={(g) => g.letter}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={
            <View>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.filters}
                scrollEnabled={false}
              >
                {TABS.map((t) => {
                  const active = t.key === tab;
                  return (
                    <Pressable
                      key={t.key}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: active }}
                      onPress={() => setTab(t.key)}
                      style={[styles.filter, active && styles.filterActive]}
                    >
                      <AppText
                        style={styles.filterText}
                        color={active ? colors.white : colors.black}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                      >
                        {t.label}
                      </AppText>
                    </Pressable>
                  );
                })}
              </ScrollView>
              {search.trim() ? (
                <AppText variant="caption" style={styles.resultCount} accessibilityLiveRegion="polite">
                  {filtered.length === 1 ? '1 result' : `${filtered.length} results`}
                </AppText>
              ) : null}
              <View style={styles.syncRow}>
                {syncJob?.error ? (
                  <AlertCircle size={14} color={colors.red} />
                ) : (
                  <Check size={14} color={colors.mint} strokeWidth={2.6} />
                )}
                <AppText variant="caption" numberOfLines={1} style={styles.syncText}>
                  {syncText}
                </AppText>
                {mayStartSync || syncRunning ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={startSync}
                    disabled={syncRunning}
                    hitSlop={8}
                  >
                    <AppText style={styles.syncAction} color={colors.aiBlue}>
                      {syncRunning ? 'Syncing…' : 'Sync now'}
                    </AppText>
                  </Pressable>
                ) : null}
              </View>
            </View>
          }
          ListEmptyComponent={
            <EmptyState
              title="No contacts found"
              description={
                search ? `Nothing in your CRM / ATS matches “${search}”.` : 'Contacts from your CRM / ATS will appear here.'
              }
            />
          }
          renderItem={({ item }) => (
            <View>
              <AppText variant="sectionTitle" style={styles.groupLetter}>
                {item.letter}
              </AppText>
              {item.contacts.map((contact) => (
                <ContactListItem
                  key={contact.id}
                  contact={contact}
                  onPress={() => openContact(contact)}
                  onCall={() => startCall(contact.phone, contact)}
                  onMessage={() => openConversation(contact, 'whatsapp')}
                />
              ))}
            </View>
          )}
        />
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  listContent: {
    paddingBottom: spacing.xl,
  },
  filters: {
    flexGrow: 1,
    gap: 6,
    paddingHorizontal: 20,
    paddingTop: spacing.xs,
  },
  // Five equal widths (All, Candidates, Clients, Suppliers, Staff).
  filter: {
    flex: 1,
    paddingHorizontal: 4,
    height: 36,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterActive: {
    backgroundColor: colors.black,
    borderColor: colors.black,
  },
  filterText: {
    fontFamily: fontFamily.bold,
    fontSize: 12,
  },
  resultCount: {
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  syncRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  syncText: {
    flex: 1,
  },
  syncAction: {
    fontFamily: fontFamily.bold,
    fontSize: 12,
  },
  groupLetter: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 4,
  },
});
