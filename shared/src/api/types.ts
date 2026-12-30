// Articulated by Ayan Bhatia

/**
 * Loose types for Claude.ai's internal conversation JSON. This is NOT a documented API: every
 * field is optional on purpose and all reading goes through the helpers in this folder, so a
 * contract change is patched in one place. See docs/reference/api-contract.md.
 */
export interface ApiContentBlock {
  type: string;
  text?: string;
  thinking?: string;
  name?: string;
  input?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface ApiAttachment {
  file_uuid?: string;
  file_name?: string;
  file_size?: number;
  file_type?: string;
  extracted_content?: string;
  preview_url?: string;
  url?: string;
}

export interface ApiFile {
  file_uuid?: string;
  file_name?: string;
  file_kind?: string;
  file_type?: string;
  mime_type?: string;
  file_size?: number;
  preview_url?: string;
  thumbnail_url?: string;
  url?: string;
}

export interface ApiMessage {
  uuid: string;
  parent_message_uuid?: string | null;
  index?: number;
  sender: string;
  /** Legacy plain-text field, used when `content` is missing. */
  text?: string;
  content?: ApiContentBlock[];
  attachments?: ApiAttachment[];
  files?: ApiFile[];
  files_v2?: ApiFile[];
  created_at?: string;
  updated_at?: string;
  stop_reason?: string | null;
  interrupted?: boolean;
  /** Set by Claude's API when a reply was cut off. */
  truncated?: boolean;
}

export interface ApiConversation {
  uuid?: string;
  name?: string;
  model?: string | null;
  created_at?: string;
  updated_at?: string;
  current_leaf_message_uuid?: string | null;
  chat_messages?: ApiMessage[];
}
