const own = (r,u) => u.profile === 'Owner_c' && String(r.Owner?.Id ?? r.Owner) === String(u.Id);
export const select = (record, user) => { if (!user) return false; return own(record,user); };
export const insert = (record, user) => { if (!user) return false; return false; };
export const update = (record, user, storeAccessor) => {
  if (!user) return false;
  const old = storeAccessor.getAll('notifications_c').find(r => String(r.Id) === String(record.Id));
  return !!old && own(old,user) && Object.keys(record).every(k =>
    k === 'isRead_c' || k === 'ModifiedOn' || k === 'ModifiedBy' || JSON.stringify(record[k]) === JSON.stringify(old[k]));
};
export const remove = (record, user) => { if (!user) return false; return false; };