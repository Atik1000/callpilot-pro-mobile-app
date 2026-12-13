import { Contact, Conversation, Message, MessageChannel } from '../types';
import type { ConversationPage, ConversationsPage, MMessage } from './mobileApi';
import { mockConversations, mockMessages } from '../data/mockMessages';
import { ApiError, jigsaw } from './api';
import { mobileApi } from './mobileApi';
import { contactService } from './contactService';
import { SERVICE_MODE, mockDelay } from './config';
import {
  ApiMessage,
  isPhoneConversationKey,
  mapConversationSummary,
  mapMessage,
  mapMobileMessage,
  MESSAGE_STATUS_PUBLIC,
  parseConversationId,
} from './mappers';

export interface Inbox {
  /** All messages, oldest first. */
  messages: Message[];
  /** Contacts for every conversation, keyed by id. */
  contacts: Record<string, Contact>;
  /**
   * Server threads (M conversations/), newest first. When present they are
   * the conversation list; each thread's history loads with getThread().
   */
  threads?: Conversation[];
  /** Server total of unread inbound messages. */
  unreadCount?: number;
}

/** Older backend or no device session: use the legacy message feed. */
function mobileUnavailable(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 404 || error.status === 403);
}

/** Up to 200 threads (offset paging, stop at next === null). */
async function getServerThreads(): Promise<Inbox> {
  const threads: Conversation[] = [];
  const messages: Message[] = [];
  let offset: number | null = 0;
  let unreadCount = 0;
  for (let page = 0; offset !== null && page < 2; page += 1) {
    const data: ConversationsPage = await mobileApi.conversations({ limit: 100, offset });
    unreadCount = data.unread_count ?? unreadCount;
    for (const t of data.results ?? []) {
      threads.push(mapConversationSummary(t));
      if (t.last_message) messages.push(mapMobileMessage(t.last_message, t.conversation_number));
    }
    offset = typeof data.next === 'number' ? data.next : null;
  }
  return { threads, messages, contacts: {}, unreadCount };
}

export interface SendMessageInput {
  conversationId: string;
  body: string;
  /** Approved template slug (e.g. "document_request"), like the web picker. */
  template?: string;
}

const liveMessageService = {
  async getInbox(): Promise<Inbox> {
    try {
      return await getServerThreads();
    } catch (error) {
      if (!mobileUnavailable(error)) throw error;
    }
    // The API caps `limit` at 100, so page with offset (up to 500 messages).
    const PAGE = 100;
    const raw: ApiMessage[] = [];
    for (let offset = 0; offset < 500; offset += PAGE) {
      const page = await jigsaw<{ results: ApiMessage[]; next?: string | null }>(
        `messages/?limit=${PAGE}&offset=${offset}`,
      );
      const results = page.results ?? [];
      raw.push(...results);
      if (!page.next || results.length < PAGE) break;
    }
    const messages = raw
      .map(mapMessage)
      .filter((m): m is Message => m !== null)
      .sort((a, b) => a.timestamp.localeCompare(b.timestamp));

    // Resolve the (few) conversation contacts so names render even when the
    // contact book page does not include them.
    const contactIds = [
      ...new Set(messages.map((m) => parseConversationId(m.conversationId).contactId)),
    ]
      // Number-only conversations have no ATS record to resolve.
      .filter((id) => !isPhoneConversationKey(id))
      .slice(0, 25);
    const resolved = await Promise.all(
      contactIds.map((id) => contactService.getContactById(id)),
    );
    const contacts: Record<string, Contact> = {};
    for (const contact of resolved) {
      if (contact) contacts[contact.id] = contact;
    }
    return { messages, contacts };
  },

  /** One thread's history, oldest first (server returns newest first). */
  async getThread(conversationNumber: string): Promise<Message[]> {
    const all: Message[] = [];
    let offset: number | null = 0;
    for (let page = 0; offset !== null && page < 5; page += 1) {
      const data: ConversationPage = await mobileApi.conversation(conversationNumber, { limit: 100, offset });
      all.push(...(data.results ?? []).map((m) => mapMobileMessage(m, conversationNumber)));
      offset = typeof data.next === 'number' ? data.next : null;
    }
    return all.sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  },

  /** Server read cursor: everything up to this inbound message is read. */
  async markRead(conversationNumber: string, throughMessageUid: string): Promise<void> {
    await mobileApi.markConversationRead(conversationNumber, throughMessageUid);
  },

  /** Sends to a server thread: the contact when matched, else its number. */
  async sendToThread(thread: Conversation, body: string, template?: string): Promise<Message> {
    const target = thread.contactId && !thread.contactId.startsWith('+') && thread.contactId !== thread.id
      ? { contact: thread.contactId }
      : thread.number
        ? { to_number: thread.number }
        : null;
    if (!target) throw new Error('This conversation has no number to reply to.');
    const response = await jigsaw<MMessage>('messages/', 'POST', {
      ...target,
      body,
      channel: 'whatsapp',
      ...(template ? { template } : {}),
    });
    return mapMobileMessage(response, thread.id);
  },

  /**
   * Sends through the CallPilot pipeline (WhatsApp with SMS fallback is
   * decided server-side). Returns the delivery status the API reports.
   */
  async sendMessage({ conversationId, body, template }: SendMessageInput): Promise<Message['status']> {
    const { contactId } = parseConversationId(conversationId);
    const target = isPhoneConversationKey(contactId)
      ? { to_number: contactId }
      : { contact: contactId };
    const response = await jigsaw<{ status?: string; uid?: string }>('messages/', 'POST', {
      ...target,
      body,
      ...(template ? { template } : {}),
    });
    return MESSAGE_STATUS_PUBLIC[response.status ?? 'queued'] ?? 'sent';
  },

  /** AI reply suggestion for a conversation (web "Suggest reply"). */
  async suggestReply(contactId: string, conversationNumber?: string): Promise<string | undefined> {
    const response = await jigsaw<{ reply?: string }>('messages/suggest-reply/', 'POST', {
      contact_uid: contactId,
      ...(conversationNumber ? { conversation_number: conversationNumber } : {}),
    });
    return response.reply || undefined;
  },
};

const mockMessageService: typeof liveMessageService = {
  async getInbox() {
    await mockDelay();
    // Mock threads use friendly ids; re-key them the way the live API does
    // (contact__channel) so names and channels resolve like production.
    const key = new Map(mockConversations.map((c) => [c.id, `${c.contactId}__${c.channel}`]));
    return {
      messages: mockMessages.map((m) => ({ ...m, conversationId: key.get(m.conversationId) ?? m.conversationId })),
      contacts: {},
    };
  },
  async getThread() {
    return [];
  },
  async markRead() {},
  async sendToThread(thread, body) {
    await mockDelay(300);
    return {
      id: `msg-mock-${Date.now()}`, conversationId: thread.id, sender: 'user', channel: 'whatsapp',
      type: 'text', content: body, timestamp: new Date().toISOString(), status: 'delivered',
    };
  },
  async sendMessage() {
    await mockDelay(300);
    return 'delivered';
  },
  async suggestReply() {
    await mockDelay(400);
    return 'Thanks for sending these over — I will review them and get back to you shortly.';
  },
};

export const messageService =
  SERVICE_MODE === 'live' ? liveMessageService : mockMessageService;

export type { MessageChannel };
