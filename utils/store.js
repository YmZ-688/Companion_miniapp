const DATA_KEY = 'companionAppData';
const SESSION_KEY = 'companionAppSession';
const SCHEMA_VERSION = 2;

const MEMBER_LOGIN_NAMES = {
  m1: 'lili',
  m2: 'xiaowen',
  m3: 'jiezai',
  m4: 'kunkun',
  m5: 'xiaoqi',
  m6: 'aci'
};

function dateString(offset = 0) {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function initialData() {
  const members = [
    { id: 'm1', name: '璃璃', avatar: '璃', game: '王者荣耀' },
    { id: 'm2', name: '小文', avatar: '文', game: '王者荣耀' },
    { id: 'm3', name: '杰崽', avatar: '杰', game: '和平精英' },
    { id: 'm4', name: '困困', avatar: '困', game: '王者荣耀' },
    { id: 'm5', name: '小绮', avatar: '绮', game: '无畏契约' },
    { id: 'm6', name: '阿辞', avatar: '辞', game: '英雄联盟' }
  ];
  const amounts = [113700, 22625, 84588, 21120, 16400, 13600];
  const offsets = [-1, -2, -3, -5, -7, -10];
  const now = Date.now();

  return {
    schemaVersion: SCHEMA_VERSION,
    members,
    accounts: [
      { id: 'a-admin', username: 'admin', password: 'admin123', displayName: '管理员', role: 'admin' },
      ...members.map(member => ({
        id: `a-${member.id}`,
        username: MEMBER_LOGIN_NAMES[member.id],
        password: '123456',
        displayName: member.name,
        role: 'member',
        memberId: member.id
      }))
    ],
    orders: members.map((member, index) => ({
      id: `o${index + 1}`,
      memberId: member.id,
      memberName: member.name,
      amountCents: amounts[index],
      date: dateString(offsets[index]),
      status: 'paid',
      note: '示例记录',
      createdAt: now + offsets[index] * 24 * 60 * 60 * 1000
    }))
  };
}

function migrateData(saved) {
  if (!saved || typeof saved !== 'object') return initialData();

  const members = Array.isArray(saved.members) ? saved.members : [];
  const orders = Array.isArray(saved.orders) ? saved.orders : [];
  let accounts = Array.isArray(saved.accounts) ? saved.accounts : [];

  if (!accounts.length) {
    accounts = [
      { id: 'a-admin', username: 'admin', password: 'admin123', displayName: '管理员', role: 'admin' },
      ...members.map(member => ({
        id: `a-${member.id}`,
        username: MEMBER_LOGIN_NAMES[member.id] || member.id,
        password: '123456',
        displayName: member.name,
        role: 'member',
        memberId: member.id
      }))
    ];
  }

  return {
    schemaVersion: SCHEMA_VERSION,
    members,
    accounts: accounts.map(account => ({
      ...account,
      username: String(account.username || '').trim().toLowerCase()
    })),
    orders: orders.map((order, index) => ({
      ...order,
      amountCents: Number.isSafeInteger(order.amountCents)
        ? order.amountCents
        : Math.round(Number(order.amount || 0) * 100),
      createdAt: Number(order.createdAt) || Date.parse(`${order.date}T12:00:00`) || Date.now() - index
    }))
  };
}

function ensureData() {
  const saved = wx.getStorageSync(DATA_KEY);
  const data = saved ? migrateData(saved) : initialData();
  saveData(data);
  return data;
}

function getData() {
  return migrateData(wx.getStorageSync(DATA_KEY));
}

function saveData(data) {
  try {
    wx.setStorageSync(DATA_KEY, { ...data, schemaVersion: SCHEMA_VERSION });
    return true;
  } catch (error) {
    return false;
  }
}

function getSession() {
  return wx.getStorageSync(SESSION_KEY) || null;
}

function setSession(account) {
  const session = {
    accountId: account.id,
    role: account.role,
    memberId: account.memberId || '',
    displayName: account.displayName
  };
  try {
    wx.setStorageSync(SESSION_KEY, session);
    return session;
  } catch (error) {
    return null;
  }
}

function clearSession() {
  try {
    wx.removeStorageSync(SESSION_KEY);
    return true;
  } catch (error) {
    return false;
  }
}

function getCurrentAccount() {
  const session = getSession();
  if (!session) return null;
  const account = getData().accounts.find(item => item.id === session.accountId);
  if (!account) clearSession();
  return account || null;
}

function parseAmountToCents(value) {
  const text = String(value || '').trim();
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null;
  const cents = Math.round(Number(text) * 100);
  return Number.isSafeInteger(cents) && cents > 0 ? cents : null;
}

function moneyFromCents(value) {
  return (Number(value || 0) / 100).toFixed(2);
}

module.exports = {
  ensureData,
  getData,
  saveData,
  getSession,
  setSession,
  clearSession,
  getCurrentAccount,
  parseAmountToCents,
  moneyFromCents
};
