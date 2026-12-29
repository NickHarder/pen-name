/**
 * Validation for runtime messages and session-stored drafts passed between the content script,
 * the service worker and the writing pad.
 */

/** The longest draft accepted between the content script, service worker and writing pad. */
export const MAX_DRAFT_LENGTH = 200_000;

/** The draft handed to the writing pad, and the tab and frame to put it back in. */
export interface PadDraft {
  readonly text: string;
  readonly tabId: number | null;
  readonly frameId: number;
}

/** The fields of a Chrome runtime message sender checked before acting on a message. */
export interface MessageSenderShape {
  readonly id?: string;
  readonly url?: string;
  readonly frameId?: number;
  readonly tab?: {
    readonly id?: number;
    readonly index?: number;
  };
}

/** A validated request from a page to open the writing pad with a draft. */
export interface OpenPadRequest {
  readonly draft: PadDraft;
  readonly tabIndex: number | undefined;
}

/** Whether a value is a non-null plain object whose properties can be inspected. */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Whether a value is a non-negative integer, as valid Chrome tab and frame ids are. */
function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

/** Validate a stored pad draft, returning `null` if any field is missing or out of range. */
export function padDraftFrom(raw: unknown): PadDraft | null {
  if (!isRecord(raw)) {
    return null;
  }
  const { text, tabId, frameId } = raw;
  if (typeof text !== "string" || text.length > MAX_DRAFT_LENGTH) {
    return null;
  }
  if (tabId !== null && !isNonNegativeInteger(tabId)) {
    return null;
  }
  if (!isNonNegativeInteger(frameId)) {
    return null;
  }
  return { text, tabId, frameId };
}

/** Validate an `open-pad` runtime message and its sender for the service worker. */
export function openPadRequestFrom(
  message: unknown,
  sender: MessageSenderShape,
  runtimeId: string,
): OpenPadRequest | null {
  if (!runtimeId || sender.id !== runtimeId || !isRecord(message)) {
    return null;
  }
  if (
    message.type !== "pen-name:open-pad" ||
    typeof message.text !== "string" ||
    message.text.length > MAX_DRAFT_LENGTH
  ) {
    return null;
  }
  const validTabId = isNonNegativeInteger(sender.tab?.id) ? sender.tab.id : null;
  const validFrameId = isNonNegativeInteger(sender.frameId) ? sender.frameId : null;
  const hasValidFrame = sender.frameId === undefined || validFrameId !== null;
  const tabId = validTabId !== null && hasValidFrame ? validTabId : null;
  const frameId = validFrameId ?? 0;
  const tabIndex = isNonNegativeInteger(sender.tab?.index) ? sender.tab.index + 1 : undefined;
  return {
    draft: { text: message.text, tabId, frameId },
    tabIndex,
  };
}

/** Validate a `put-back` runtime message and its sender for the content script. */
export function putBackTextFrom(
  message: unknown,
  sender: MessageSenderShape,
  runtimeId: string,
  padUrl: string,
): string | null {
  if (!runtimeId || !padUrl || sender.id !== runtimeId || sender.tab !== undefined) {
    return null;
  }
  const senderUrl = sender.url;
  const fromPad =
    typeof senderUrl === "string" &&
    (senderUrl === padUrl ||
      senderUrl.startsWith(`${padUrl}?`) ||
      senderUrl.startsWith(`${padUrl}#`));
  if (!fromPad || !isRecord(message)) {
    return null;
  }
  if (
    message.type !== "pen-name:put-back" ||
    typeof message.text !== "string" ||
    message.text.length > MAX_DRAFT_LENGTH
  ) {
    return null;
  }
  return message.text;
}
