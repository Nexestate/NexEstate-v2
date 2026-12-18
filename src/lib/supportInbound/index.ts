export {
  SVIX_HEADER_ID,
  SVIX_HEADER_SIGNATURE,
  SVIX_HEADER_TIMESTAMP,
  decodeSvixSigningSecret,
  verifySvixWebhookSignature,
  type WebhookVerifyResult,
} from './webhookSignature';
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
} from './threadMatching';
export {
  evaluateInboundLoopRisk,
  isLikelyAutoresponse,
  isMailerDaemonAddress,
  referencesDepth,
  type LoopCheckResult,
} from './loopPrevention';
export { interpretSupportInboundIngestDisabled } from './inboundKillSwitch';
export { runSupportInboundIngress, SUPPORT_INBOUND_EDGE_STAGE_ORDER } from './ingressPipeline';
export {
  checkProviderEventReplay,
  createBoundedReplayStore,
  isStaleProviderEvent,
  type ReplayCheckResult,
  type ReplayStore,
} from './replayProtection';
export { normalizeEmailAddress, validateInboundSender, type SenderValidationResult } from './senderMatch';
export { resolveInboundRouting, type InboundRoutingOutcome } from './unmatchedHandling';
export { sanitizeInboundBody, stripDangerousInboundHtml, htmlToPlainText, type SanitizedInboundBody } from './htmlSanitize';
export { parseInboundAttachments, type AttachmentParseResult, type InboundAttachmentMeta, type RawInboundAttachment } from './attachments';
export {
  buildSupportInboundAuditRecord,
  serializeAuditRecordForQueue,
  type SupportInboundAuditEvent,
  type SupportInboundAuditRecord,
} from './auditHooks';
export { planInboundNotification, planInboundSecurityNotification, type PlannedInboundNotification } from './notificationHook';
export {
  processInboundEmailScaffold,
  type InboundSenderContext,
  type ProcessInboundEmailResult,
  type ResendInboundPayload,
} from './processInboundEmail';
export {
  createMemoryDurableBacking,
  createMemoryDurableInboundStore,
  createServiceRoleDurableInboundStore,
  type DurableInboundEventStore,
} from './durableStore';
export { mapInboundTicket } from './ticketMapping';
export { inboundWebhookResponse } from './webhookHttp';
export { SUPPORT_INBOUND_MAX_BODY_BYTES, isInboundBodyTooLarge } from './httpLimits';
export { redactInboundPii } from './piiRedact';
