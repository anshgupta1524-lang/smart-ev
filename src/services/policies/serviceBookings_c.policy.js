export const select = (record, user, storeAccessor) => {
  if (!user) return false;
  return user.profile === 'Owner_c' && storeAccessor.getAll('vehicles_c').some(v =>
    String(v.Id) === String(record.vehicle_c?.Id ?? record.vehicle_c) &&
    String(v.Owner?.Id ?? v.Owner) === String(user.Id));
};
export const insert = (record, user, storeAccessor) => {
  if (!user) return false;
  return user.profile === 'Owner_c' &&
    record.bookingStatus_c == null && record.currentStage_c == null && record.bookingId_c == null &&
    storeAccessor.getAll('vehicles_c').some(v => String(v.Id) === String(record.vehicle_c?.Id ?? record.vehicle_c) && String(v.Owner?.Id ?? v.Owner) === String(user.Id)) &&
    storeAccessor.getAll('serviceCentres_c').some(c => String(c.Id) === String(record.serviceCentre_c?.Id ?? record.serviceCentre_c) && c.availableSlots_c > 0);
};
export const update = (record, user) => { if (!user) return false; return false; };
export const remove = (record, user) => { if (!user) return false; return false; };