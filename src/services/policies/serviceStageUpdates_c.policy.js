export const select = (record, user, storeAccessor) => {
  if (!user) return false;
  return user.profile === 'Owner_c' && storeAccessor.getAll('serviceBookings_c').some(b =>
    String(b.Id) === String(record.booking_c?.Id ?? record.booking_c) &&
    storeAccessor.getAll('vehicles_c').some(v =>
      String(v.Id) === String(b.vehicle_c?.Id ?? b.vehicle_c) && String(v.Owner?.Id ?? v.Owner) === String(user.Id)));
};
export const insert = (record, user) => { if (!user) return false; return false; };
export const update = (record, user) => { if (!user) return false; return false; };
export const remove = (record, user) => { if (!user) return false; return false; };