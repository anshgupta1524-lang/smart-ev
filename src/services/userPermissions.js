import { createPermissions } from '@/services/permissions';

export const PROFILES = {
  Owner_c: { label: 'EV Owner', isDefault: true, isPublic: false, canManageTeam: false, reportsTo: null },
};
const TABLE_PERMISSIONS = {
  Owner_c: {
    vehicles_c: { access: 'Full' },
    serviceBookings_c: { access: 'Create,Read', readOnlyFields: ['bookingId_c', 'bookingStatus_c', 'currentStage_c', 'totalStages_c'] },
    serviceStageUpdates_c: { access: 'Read' },
    maintenanceSchedules_c: { access: 'Read' },
    serviceRecords_c: { access: 'Read' },
    invoices_c: { access: 'Read' },
    notifications_c: { access: 'Read,Update', readOnlyFields: ['notificationType_c', 'message_c', 'relatedBooking_c', 'notifiedAt_c'] },
    serviceCentres_c: { access: 'Read' },
  },
};
export const { getTableAccess, getFieldAccess, getProfileMeta } = createPermissions(PROFILES, TABLE_PERMISSIONS);