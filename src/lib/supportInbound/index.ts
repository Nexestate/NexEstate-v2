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