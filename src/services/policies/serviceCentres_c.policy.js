export const select = (record, user) => { if (!user) return false; return user.profile === 'Owner_c'; };
export const insert = (record, user) => { if (!user) return false; return false; };
export const update = (record, user) => { if (!user) return false; return false; };
export const remove = (record, user) => { if (!user) return false; return false; };