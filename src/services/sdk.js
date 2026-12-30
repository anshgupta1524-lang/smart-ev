import { mockData } from './mockData';
import { policies } from './policies';

// Browser-only demo. No remote client or persistent user credentials.
const db = structuredClone(mockData);
const accessor = { getAll: name => db[name] ?? [] };
const id = value => value?.Id ?? value;
const same = (a, b) => String(id(a)) === String(id(b));
const filters = {
  eq: (key, value) => row => same(row[key], value),
  contains: (key, value) => row => String(row[key]?.Name ?? row[key] ?? '').toLowerCase().includes(value.toLowerCase()),
  isIn: (key, values) => row => values.some(v => same(row[key], v)),
  between: (key, start, end) => row => row[key] >= start && row[key] <= end,
  gt: (key, value) => row => row[key] > value,
  gte: (key, value) => row => row[key] >= value,
  lte: (key, value) => row => row[key] <= value,
  and: (...tests) => row => tests.filter(Boolean).every(test => test(row)),
  or: (...tests) => row => tests.filter(Boolean).some(test => test(row)),
  not: test => row => !test(row),
};

const listeners = new Set();
let account = sessionStorage.getItem('smartev.signedOut') ? null : db.users[0];
function user() {
  if (!account) return null;
  const { password, ...data } = account;
  return { ...data, profile: 'Owner_c', firstName: data.FirstName, lastName: data.LastName, emailAddress: data.Email };
}
function setAccount(next) {
  account = next;
  if (next) sessionStorage.removeItem('smartev.signedOut');
  else sessionStorage.setItem('smartev.signedOut', '1');
  sessionStorage.removeItem('smartev.vehicle');
  const value = user();
  listeners.forEach(fn => fn({ status: value ? 'authenticated' : 'anonymous', user: value }));
  return { ok: true, value };
}
const fail = message => ({ ok: false, error: { message } });
const unavailable = () => fail('This feature requires a connected backend.');
const session = {
  user, getUser: user,
  subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  logout: () => setAccount(null),
  openDemo: () => setAccount(db.users[0]),
  login({ email, password }) {
    const match = db.users.find(u => u.Email.toLowerCase() === email.trim().toLowerCase() && u.password === password);
    return match ? setAccount(match) : fail('Invalid local demo credentials.');
  },
  register({ email, password }) {
    if (db.users.some(u => u.Email.toLowerCase() === email.trim().toLowerCase())) return fail('Email already registered.');
    const Id = crypto.randomUUID();
    const Name = email.split('@')[0];
    const entry = { Id, userId: Id, Name, FirstName: Name, Email: email.trim(), password };
    db.users.push(entry);
    return setAccount(entry);
  },
  changePassword({ currentPassword, newPassword, confirmPassword }) {
    if (!account || account.password !== currentPassword || newPassword !== confirmPassword) return fail('Check your passwords.');
    account.password = newPassword;
    return { ok: true };
  },
  sendResetLink: unavailable, resetPassword: unavailable,
  verifyEmail: unavailable, resendVerificationCode: unavailable,
};

function table(name) {
  const rows = db[name];
  const policy = policies[name];
  if (!rows || !policy) throw new Error('Unknown local table: ' + name);
  const allowed = (action, row) => policy[action](row, user(), accessor);
  let test = () => true, offset = 0, size = Infinity, buckets = [];
  const sort = [];
  function mutate(action, payload) {
    const data = [], messages = [];
    const results = Array.isArray(payload) ? payload : [payload];
    for (const input of results) {
      const index = rows.findIndex(r => same(r, input));
      const row = action === 'insert'
        ? { ...input, Id: crypto.randomUUID(), Owner: { Id: account?.Id, Name: account?.Name }, CreatedOn: new Date().toISOString() }
        : { ...rows[index], ...(action === 'update' ? input : {}) };
      if ((action !== 'insert' && index < 0) || !allowed(action, row)) {
        messages.push('Record unavailable or action not permitted.');
        continue;
      }
      if (name === 'serviceBookings_c' && action === 'insert') {
        for (const [field, source] of [['vehicle_c','vehicles_c'],['serviceCentre_c','serviceCentres_c']]) {
          const ref = db[source].find(r => same(r, row[field]));
          row[field] = { Id: ref.Id, Name: ref.Name };
        }
        row.bookingId_c = row.Name;
        row.bookingStatus_c = 'Pending Approval';
      }
      if (action === 'insert') rows.push(row);
      else if (action === 'remove') rows.splice(index, 1);
      else rows[index] = row;
      data.push(row);
    }
    return { data, results, messages, success: !messages.length, partial: !!data.length && !!messages.length };
  }
  return {
    select() { return this; },
    where(predicate) { test = predicate ?? (() => true); return this; },
    orderBy(key) { sort.push([key, 1]); return this; },
    orderByDesc(key) { sort.push([key, -1]); return this; },
    page(page, limit) { offset = (page - 1) * limit; size = limit; return this; },
    limit(limit) { size = limit; return this; },
    aggregate(items) { buckets = items; return this; },
    async get(key) {
      const data = rows.find(r => same(r, key) && allowed('select', r));
      return { success: !!data, data };
    },
    async fetch() {
      const today = new Date().toLocaleDateString('sv-SE');
      if (name === 'maintenanceSchedules_c') {
        for (const row of rows) row.isOverdue_c = !row.isCompleted_c && !!row.scheduledDate_c && row.scheduledDate_c < today;
      }
      const all = rows.filter(r => allowed('select', r) && test(r));
      for (const [key, direction] of [...sort].reverse()) {
        all.sort((a,b) => direction * String(a[key] ?? '').localeCompare(String(b[key] ?? ''), undefined, { numeric: true }));
      }
      const aggregators = buckets.map(({ id, fields: [spec], where }) => {
        const group = where ? all.filter(where) : all;
        const count = spec.fn === 'sum' ? group.reduce((n,r) => n + Number(r[spec.field] ?? 0), 0) : group.length;
        return { id, data: { count } };
      });
      return { success: true, data: all.slice(offset, offset + size), total: all.length, hasMore: offset + size < all.length, aggregators };
    },
    create: input => mutate('insert', input),
    update: input => mutate('update', input),
    remove: input => mutate('remove', input),
  };
}

const admin = {
  async fetch(_, { fields }) {
    const current = user();
    const prefs = Object.fromEntries(fields.map(({field}) => [field.Name, current?.[field.Name]]));
    return { success: !!current, data: current ? [prefs] : [] };
  },
  async update(_, input) {
    if (!account || !same(account, input)) return { success: false, messages: ['Sign in first.'] };
    for (const [key, value] of Object.entries(input)) if (key.endsWith('_c')) account[key] = value;
    return { success: true, data: [user()] };
  },
};
const storage = {
  validate(file, config) {
    const valid = config.supportedExtensions.includes(file.name.split('.').pop().toLowerCase())
      && file.size <= config.maxValue * 1024 && /^image\/(jpeg|png|webp)$/.test(file.type);
    return { valid, error: 'Unsupported image or file too large.' };
  },
  upload(file, { onProgress }) {
    onProgress(100);
    return { blob: file, name: file.name, type: file.type, size: file.size };
  },
  preview: file => ({ url: URL.createObjectURL(file.blob), name: file.name }),
  download: file => storage.preview(file),
  toCreateFormat: files => files,
  toUpdateFormat: files => files,
};
export const sdk = { filters, session, table, admin, storage, functions: { invoke: unavailable } };
