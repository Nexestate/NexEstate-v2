export {
  SVIX_HEADER_ID,
  SVIX_HEADER_SIGNATURE,
  SVIX_HEADER_TIMESTAMP,
  decodeSvixSigningSecret,
  verifySvixWebhookSignature,
  type WebhookVerifyResult,
} from './webhookSignature.ts';
export {
  REPLY_PLUS_TAG_PREFIX,
  collectMessageIdHeaders,
  extractPlusTag,
  extractProviderMessageToken,
  matchInboundThread,
  matchInquiryIdFromPlusTag,
  matchReplyIdFromPlusTag,
  normalizeMessageId,
  parseEmailAddress,
  type InboundThreadMatch,
} from './threadMatching.ts';
export {
  evaluateInboundLoopRisk,
  isLikelyAutoresponse,
  isMailerDaemonAddress,
  referencesDepth,
  type LoopCheckResult,
} from './loopPrevention.ts';
export { interpretSupportInboundIngestDisabled } from './inboundKillSwitch.ts';
export { runSupportInboundIngress, SUPPORT_INBOUND_EDGE_STAGE_ORDER } from './ingressPipeline.ts';
export {
  checkProviderEventReplay,
  createBoundedReplayStore,
  isStaleProviderEvent,
  type ReplayCheckResult,
  type ReplayStore,
} from './replayProtection.ts';
export { normalizeEmailAddress, validateInboundSender, type SenderValidationResult } from './senderMatch.ts';
export { resolveInboundRouting, type InboundRoutingOutcome } from './unmatchedHandling.ts';
export { sanitizeInboundBody, stripDangerousInboundHtml, htmlToPlainText, type SanitizedInboundBody } from './htmlSanitize.ts';
export { parseInboundAttachments, type AttachmentParseResult, type InboundAttachmentMeta, type RawInboundAttachment } from './attachments.ts';
export {
  buildSupportInboundAuditRecord,
  serializeAuditRecordForQueue,
  type SupportInboundAuditEvent,
  type SupportInboundAuditRecord,
} from './auditHooks.ts';
export { planInboundNotification, planInboundSecurityNotification, type PlannedInboundNotification } from './notificationHook.ts';
export {
  processInboundEmailScaffold,
  type InboundSenderContext,
  type ProcessInboundEmailResult,
  type ResendInboundPayload,
} from './processInboundEmail.ts';
export {
  createMemoryDurableBacking,
  createMemoryDurableInboundStore,
  createServiceRoleDurableInboundStore,
  type DurableInboundEventStore,
} from './durableStore.ts';
export { mapInboundTicket } from './ticketMapping.ts';
export { inboundWebhookResponse } from './webhookHttp.ts';
export { SUPPORT_INBOUND_MAX_BODY_BYTES, isInboundBodyTooLarge } from './httpLimits.ts';
export { redactInboundPii } from './piiRedact.ts';
