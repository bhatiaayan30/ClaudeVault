// Articulated by Ayan Bhatia

/** Checks live data against what this tool expects, and says exactly what differs. */
export interface ContractIssue {
  level: 'warn' | 'fail';
  message: string;
}

export interface ConversationStats {
  messages: number;
  onBranch: number | null;
  blockTypes: string[];
  tools: string[];
  senders: string[];
}

const KNOWN_BLOCKS = new Set(['text', 'thinking', 'redacted_thinking', 'tool_use', 'tool_result', 'server_tool_use', 'web_search_tool_result', 'image', 'document', 'token_budget']);
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const list = (s: Iterable<string>): string => [...s].sort().join(', ') || 'none';
const ROOT_PARENT = /^00000000-0000-(?:0000-0000|4000-8000)-000000000000$/i;

/** Claude may refer to a virtual root that is absent from chat_messages. */
function isRootReference(m: Record<string, unknown>): boolean {
  return m.sender === 'human' && (m.index === 0 ||
    (typeof m.parent_message_uuid === 'string' && ROOT_PARENT.test(m.parent_message_uuid)));
}

export function validateConversation(data: unknown): { issues: ContractIssue[]; stats: ConversationStats } {
  const issues: ContractIssue[] = [];
  const stats: ConversationStats = { messages: 0, onBranch: null, blockTypes: [], tools: [], senders: [] };
  if (!isObj(data)) {
    issues.push({ level: 'fail', message: 'The conversation response is not a JSON object.' });
    return { issues, stats };
  }
  const msgs = data.chat_messages;
  if (!Array.isArray(msgs)) {
    issues.push({ level: 'fail', message: `"chat_messages" is missing; the response has these top-level fields instead: ${list(Object.keys(data))}.` });
    return { issues, stats };
  }
  stats.messages = msgs.length;

  const uuids = new Set<string>();
  const senders = new Set<string>();
  const blockTypes = new Set<string>();
  const tools = new Set<string>();
  let noUuid = 0, noContent = 0, badBlocks = 0, danglingParents = 0;
  for (const m of msgs) {
    if (!isObj(m)) { noUuid++; continue; }
    if (typeof m.uuid === 'string') uuids.add(m.uuid); else noUuid++;
    if (typeof m.sender === 'string') senders.add(m.sender);
    if (Array.isArray(m.content)) {
      for (const b of m.content) {
        if (!isObj(b) || typeof b.type !== 'string') { badBlocks++; continue; }
        blockTypes.add(b.type);
        if (b.type === 'tool_use' && typeof b.name === 'string') tools.add(b.name);
      }
    } else if (typeof m.text !== 'string') noContent++;
  }
  for (const m of msgs) {
    if (isObj(m) && typeof m.parent_message_uuid === 'string' && m.parent_message_uuid &&
      !uuids.has(m.parent_message_uuid) && !isRootReference(m)) danglingParents++;
  }
  stats.blockTypes = [...blockTypes].sort();
  stats.tools = [...tools].sort();
  stats.senders = [...senders].sort();

  if (noUuid) issues.push({ level: 'warn', message: `${noUuid} message(s) have no "uuid"; the active branch cannot be followed for them.` });
  const oddSenders = [...senders].filter((s) => s !== 'human' && s !== 'assistant');
  if (oddSenders.length) issues.push({ level: 'warn', message: `Unexpected "sender" values: ${list(oddSenders)} (expected human, assistant). Those messages are skipped.` });
  if (!senders.has('human') && msgs.length) issues.push({ level: 'warn', message: 'No message has sender "human".' });
  if (noContent) issues.push({ level: 'warn', message: `${noContent} message(s) have neither a "content" array nor "text".` });
  if (badBlocks) issues.push({ level: 'warn', message: `${badBlocks} content block(s) have no string "type".` });
  const unknownBlocks = [...blockTypes].filter((t) => !KNOWN_BLOCKS.has(t));
  if (unknownBlocks.length) issues.push({ level: 'warn', message: `New content block types: ${list(unknownBlocks)}. They are ignored, so something may be missing from exports.` });
  if (danglingParents) issues.push({ level: 'warn', message: `${danglingParents} message(s) point to a parent that is not in the response.` });

  const leaf = data.current_leaf_message_uuid;
  if (typeof leaf !== 'string') {
    issues.push({ level: 'warn', message: 'No "current_leaf_message_uuid": exports fall back to message order, so edited or regenerated branches may be mixed in.' });
  } else if (!uuids.has(leaf)) {
    issues.push({ level: 'warn', message: '"current_leaf_message_uuid" does not match any message; falling back to message order.' });
  } else {
    const byUuid = new Map(msgs.filter(isObj).map((m) => [m.uuid as string, m]));
    const seen = new Set<string>();
    for (let cur = byUuid.get(leaf); cur && !seen.has(cur.uuid as string); cur = byUuid.get(cur.parent_message_uuid as string)) seen.add(cur.uuid as string);
    stats.onBranch = seen.size;
  }
  return { issues, stats };
}

export type UsageState = 'values' | 'empty' | 'unexpected';

/** Null windows are valid on plans that do not expose usage percentages. */
export function validateUsage(json: unknown): { state: UsageState; detail: string } {
  if (!isObj(json)) return { state: 'unexpected', detail: 'The usage response is not a JSON object.' };
  if (!('five_hour' in json) && !('seven_day' in json)) {
    return { state: 'unexpected', detail: `Usage windows are missing from the response; fields are: ${list(Object.keys(json))}.` };
  }
  const windows = ['five_hour', 'seven_day'].map((k) => json[k]).filter(isObj);
  const numeric = windows.filter((w) => typeof w.utilization === 'number' && Number.isFinite(w.utilization) && w.utilization >= 0);
  if (!numeric.length) return { state: 'empty', detail: 'Claude returned no usage percentages for these windows. This can occur on the Free plan.' };
  return { state: 'values', detail: `${numeric.length} window(s) with live numbers.` };
}
