const own = (r, u) => u.profile === 'Owner_c' && String(r.Owner?.Id ?? r.Owner) === String(u.Id);
export const select = (record, user) => { if (!user) return false; return own(record, user); };
export const insert = (record, user) => { if (!user) return false; return user.profile === 'Owner_c'; };
export const update = (record, user) => { if (!user) return false; return own(record, user); };
export const remove = (record, user, storeAccessor) => {
  if (!user) return false;
  return own(record, user) && !['serviceBookings_c','maintenanceSchedules_c','serviceRecords_c','invoices_c'].some(t =>
    storeAccessor.getAll(t).some(r => String(r.vehicle_c?.Id ?? r.vehicle_c) === String(record.Id)));
};