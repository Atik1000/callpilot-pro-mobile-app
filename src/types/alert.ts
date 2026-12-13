export type AlertKind =
  | 'ai-suggestion'
  | 'shift-fill'
  | 'documents'
  | 'missed-call'
  | 'client-order';

export type AlertStatus = 'new' | 'actioned' | 'dismissed';

export interface AppAlert {
  id: string;
  kind: AlertKind;
  /** Fix list §6 type: decides the diamond colour and plain-English title. */
  type: import('../utils/alertMeta').AlertType;
  /** Person the alert is about, shown on the one-line row. */
  name?: string;
  /** Duplicates folded into this row (all are marked read together). */
  mergedIds?: string[];
  title: string;
  description: string;
  timestamp: string;
  status: AlertStatus;
  /** Server-side read flag (web parity: All vs Unread). */
  isRead?: boolean;
  /** AI suggestions require explicit confirmation before mock execution */
  requiresConfirmation?: boolean;
  relatedContactId?: string;
  relatedConversationId?: string;
  /** Server diamond colour (mobile API); overrides the type's default. */
  tone?: import('../utils/alertMeta').AlertTone;
  /** Call this alert is about (opens the call record). */
  relatedCallId?: string;
  /** Mobile API alert: read via POST …/open/. */
  mobile?: boolean;
}
