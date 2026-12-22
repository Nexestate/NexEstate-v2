export { ServiceError, isDemoMode, getSupabaseClient, requireSupabase, throwIfError } from './serviceHelpers';

export {
  fetchAccessibleProperties,
  fetchAccessiblePropertyIds,
  isSharedOnlyRole,
} from './accessiblePropertiesService';
export { fetchProperties, fetchProperty, createProperty, updateProperty } from './propertiesService';
export { grantPropertyAccess } from './propertyShareService';
export {
  saveBrokerageAgreementDraft,
  fetchBrokerageDrafts,
  isBrokerageDraftLink,
  parseBrokerageDraft,
} from './brokerageAgreementDraftService';
export { createUnit, updateUnit, releaseUnitOccupancy } from './unitsService';
export { saveUnitOnboarding } from './unitOnboardingService';
export type { UnitOnboardingSubmit, UnitOccupancyMode } from './unitOnboardingService';
export type { UnitInsert, UnitUpdate } from './unitsService';
export type { PropertyInsert } from './propertiesService';
export {
  fetchLeads,
  fetchClients,
  createLead,
  createClient,
  convertLeadToClient,
  findClientsByPhone,
  fetchLeadsForClient,
  updateClient,
  updateLead,
  updateLeadStatus,
} from './leadsService';
export { fetchClientActivity, fetchLeadActivity } from './crmActivityService';
export type { CrmActivityItem, CrmActivityKind } from './crmActivityService';
export type { ClientPayload } from './leadsService';
export {
  findMatchesForClient,
  findMatchesForLead,
  findMatchingClientsForProperty,
  notifyReverseMatches,
  notifyLeadPropertyMatches,
} from './matchingService';
export {
  fetchClientListingOffers,
  recordClientListingOffer,
  dismissClientListingOffer,
} from './clientListingOfferService';
export type { ClientListingOfferRow } from './clientListingOfferService';
export type { LeadMatchResult } from './matchingService';
export {
  createLandingPage,
  fetchLandingPageForProperty,
  getPublicLandingPage,
  submitPublicLead,
} from './landingPagesService';
export type { PropertyLandingPage, PublicLandingPage } from './landingPagesService';
export {
  fetchLeases,
  fetchLeasesForProperties,
  fetchTenants,
  fetchTenantsForProperties,
  createTenant,
  createTenantWithLease,
  createTenantWithoutLease,
  attachTenantToUnit,
  createLease,
  createRenewalLease,
  updateTenant,
  updateLease,
  reassignLeaseUnit,
  endActiveLease,
  fetchLeaseById,
  fetchTenantById,
} from './leasesService';
export type { AttachTenantToUnitInput, CreateTenantWithLeaseInput, CreateTenantWithoutLeaseInput } from './leasesService';
export {
  fetchSigningLink,
  completeSigning,
  fetchSigningLinks,
  fetchSigningLinksForClient,
} from './signingService';
export {
  fetchUnitMarketingListing,
  upsertUnitMarketingListing,
  upsertPropertyMarketingListing,
  setMarketingListingLifecycle,
  uploadMarketingListingImage,
} from './marketingListingService';
export {
  fetchMarketingListingVideos,
  uploadMarketingListingVideo,
  deleteMarketingListingVideo,
  revokeMarketingListingVideos,
} from './marketingListingVideoService';
export {
  fetchPublicMarketingListing,
  fetchPublicListingVideos,
  fetchPublicReelsFeed,
} from './publicMarketingService';
export {
  fetchTasks,
  fetchTasksForClient,
  fetchTasksForProperty,
  createTask,
  updateTask,
  updateTaskStatus,
} from './tasksService';
export {
  fetchNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  getUnreadCount,
  createNotification,
  emitNotificationDedupeKey,
  uniqueNotificationsById,
} from './notificationsService';
export type { CreateNotificationPayload } from './notificationsService';
export {
  fetchPayments,
  fetchPaymentById,
  createPayment,
  createPaymentRequest,
  updatePayment,
  confirmTransferPayment,
  getPublicPaymentCheckout,
  submitPaymentTransferProof,
  initPaymentSession,
  completePublicPayment,
  simulateCardPayment,
  issueInvoice,
  fetchPaymentIntegrations,
  upsertPaymentIntegration,
  fetchOutboundWebhooks,
  upsertOutboundWebhook,
  deleteOutboundWebhook,
  getPaymentCheckoutUrl,
} from './paymentsService';
export type { PaymentInsert } from './paymentsService';
export { fetchAuctions, createAuction, fetchAuctionEligiblePropertyOptions } from './auctionsService';
export type { AuctionInsert } from './auctionsService';
export { fetchSharedWithUser } from './sharedPropertiesService';
export type { SharedPropertySummary } from './sharedPropertiesService';
export { fetchFavorites, addFavorite, removeFavorite } from './favoritesService';
export { searchPublicProperties } from './buyerSearchService';
export { updateProfile, ensureProfile } from './profilesService';
export type { ProfileUpdatePayload } from './profilesService';
export {
  fetchBrokerDashboardStats,
  fetchManagedPropertySidebar,
} from './brokerStatsService';
export type { BrokerDashboardStats, ManagedPropertySidebarItem } from './brokerStatsService';
export {
  fetchAdminDashboardStats,
  fetchRoleDistribution,
  fetchRecentUsers,
  roleLabel,
} from './adminStatsService';
export { fetchAdminProfiles } from './adminUsersService';
export { fetchAdminPropertyShares } from './adminSharesService';
export { fetchImportBatches, runAdminPropertyImport } from './adminImportService';
export type { AdminImportResult, ImportBatchRow } from './adminImportService';
export {
  createSupportTicket,
  fetchMySupportTickets,
  fetchAdminSupportTickets,
  updateSupportTicketStatus,
} from './supportTicketsService';
export type { SupportTicket, SupportTicketStatus } from './supportTicketsService';
export type { AdminDashboardStats, DailyActivity, RoleDistributionItem } from './adminStatsService';

export {
  STORAGE_BUCKETS,
  getPropertyImagePublicUrl,
  resolvePropertyImageRef,
  getSignedContractUrl,
  uploadPropertyImage,
  uploadPropertyGallery,
  revokePublishedListingMedia,
  setPropertyImages,
  deletePropertyImage,
  uploadSignedContract,
} from './storageService';

export {
  uploadTenantDocument,
  deleteTenantDocument,
  fetchTenantDocumentFiles,
  getTenantDocumentDownloadUrl,
  documentsForTenant,
} from './tenantDocumentsService';

export { invokeEdgeFunction, notifyShare, generateAgreementPdf } from './edgeFunctions';
