const cloud = require('wx-server-sdk');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });

const db = cloud.database();
const users = db.collection('users');
const orders = db.collection('orders');
const auditLogs = db.collection('audit_logs');

function result(data = {}) {
  return { ok: true, ...data };
}

function failure(code, message) {
  return { ok: false, code, message };
}

function cleanText(value, maxLength) {
  return String(value || '').trim().slice(0, maxLength);
}

function normalizePhone(value) {
  return String(value || '').replace(/\s+/g, '');
}

function maskPhone(phone) {
  const value = String(phone || '');
  if (value.length < 7) return value;
  return `${value.slice(0, 3)}****${value.slice(-4)}`;
}

function orderWriteFailure(error) {
  const code = String(error && (error.errCode || error.errcode || error.code) || 'UNKNOWN');
  const message = String(error && (error.errMsg || error.errmsg || error.message) || '');
  const details = `${code} ${message}`;
  if (/DATABASE_COLLECTION_NOT_EXIST|-502005|collection.+not.+exist/i.test(details)) {
    return failure('ORDERS_COLLECTION_MISSING', '云数据库缺少 orders 集合，请管理员先创建');
  }
  if (/DATABASE_PERMISSION_DENIED|permission|access denied/i.test(details)) {
    return failure('ORDER_WRITE_FORBIDDEN', 'orders 集合无法写入，请检查数据库权限');
  }
  if (/EXCEED|QUOTA|LIMIT|RESOURCE_OVERDUE/i.test(details)) {
    return failure('ORDER_WRITE_LIMITED', `数据库写入额度受限（${code}）`);
  }
  return failure('ORDER_SAVE_FAILED', `订单保存失败（${code}），请查看云函数日志`);
}

function publicProfile(user) {
  if (!user) return { status: 'unregistered' };
  return {
    id: user._id,
    name: user.name,
    game: user.game,
    avatarFileId: user.avatarFileId || '',
    avatarUrl: user.avatarFileId || '',
    avatarText: Array.from(user.name || '?')[0],
    role: user.role,
    status: user.status,
    phoneMasked: maskPhone(user.phone),
    rejectReason: user.status === 'rejected' ? user.rejectReason || '' : ''
  };
}

async function resolveAvatarUrls(items) {
  const list = Array.isArray(items) ? items : [];
  const fileIds = [...new Set(list
    .map(item => item && item.avatarUrl)
    .filter(value => typeof value === 'string' && value.startsWith('cloud://')))];
  if (!fileIds.length) return list;

  const urlByFileId = {};
  for (let index = 0; index < fileIds.length; index += 50) {
    try {
      const response = await cloud.getTempFileURL({
        fileList: fileIds.slice(index, index + 50)
      });
      (response.fileList || []).forEach(file => {
        if (file.fileID && file.tempFileURL) urlByFileId[file.fileID] = file.tempFileURL;
      });
    } catch (error) {
      console.error('resolveAvatarUrls failed', error);
    }
  }

  return list.map(item => {
    const value = item && item.avatarUrl;
    if (typeof value !== 'string' || !value.startsWith('cloud://')) return item;
    return { ...item, avatarUrl: urlByFileId[value] || '' };
  });
}

function chinaDateString(timestamp = Date.now()) {
  return new Date(timestamp + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function publicOrder(order) {
  return {
    id: order._id,
    memberName: order.memberName,
    amountCents: order.amountCents,
    date: order.date,
    status: order.status,
    note: order.note || '',
    createdAt: order.createdAt,
    reviewedAt: order.reviewedAt
  };
}

async function findUserByOpenId(openid) {
  const response = await users.where({ openid }).limit(1).get();
  return response.data[0] || null;
}

async function requireAdmin(openid) {
  const user = await findUserByOpenId(openid);
  if (!user || user.status !== 'approved' || user.role !== 'admin') return null;
  return user;
}

async function writeAudit(data) {
  try {
    await auditLogs.add({ data: { ...data, createdAt: db.serverDate() } });
  } catch (error) {
    console.error('writeAudit failed', error);
  }
}

function isConfiguredAdmin(openid) {
  const adminOpenId = String(process.env.ADMIN_OPENID || '').trim();
  return Boolean(adminOpenId) && openid === adminOpenId;
}

async function ensureConfiguredAdmin(user, openid) {
  if (!user || !isConfiguredAdmin(openid)) return user;
  if (user.role === 'admin' && user.status === 'approved') return user;

  await users.doc(user._id).update({
    data: {
      role: 'admin',
      status: 'approved',
      rejectReason: '',
      updatedAt: db.serverDate()
    }
  });
  await writeAudit({
    action: 'admin_role_synced',
    actorOpenId: openid,
    targetUserId: user._id
  });
  return { ...user, role: 'admin', status: 'approved', rejectReason: '' };
}

async function getProfile(openid) {
  const existing = await findUserByOpenId(openid);
  const user = await ensureConfiguredAdmin(existing, openid);
  const [profile] = await resolveAvatarUrls([publicProfile(user)]);
  return result({ profile, openid });
}

async function register(openid, event) {
  let existing = await findUserByOpenId(openid);
  existing = await ensureConfiguredAdmin(existing, openid);
  if (existing && ['pending', 'approved'].includes(existing.status)) {
    const [profile] = await resolveAvatarUrls([publicProfile(existing)]);
    return result({ profile });
  }

  const name = cleanText(event.name, 20);
  const game = cleanText(event.game, 30);
  const phone = normalizePhone(event.phone);
  const avatarFileId = cleanText(event.avatarFileId, 512);
  if (!name) return failure('NAME_REQUIRED', '请输入成员昵称');
  if (!game) return failure('GAME_REQUIRED', '请输入游戏或分区');
  if (!avatarFileId.startsWith('cloud://')) return failure('AVATAR_REQUIRED', '请选择微信头像');
  if (!/^1[3-9]\d{9}$/.test(phone)) {
    return failure('INVALID_PHONE', '请输入正确的11位中国大陆手机号');
  }

  const phoneOwnerResponse = await users.where({ phone }).limit(1).get();
  const phoneOwner = phoneOwnerResponse.data[0];
  if (phoneOwner && phoneOwner.openid !== openid) {
    return failure('PHONE_IN_USE', '该手机号已绑定其他微信账号');
  }

  const isAdmin = isConfiguredAdmin(openid);
  const userData = {
    openid,
    phone,
    countryCode: '86',
    name,
    game,
    avatarFileId,
    role: isAdmin ? 'admin' : 'member',
    status: isAdmin ? 'approved' : 'pending',
    rejectReason: '',
    updatedAt: db.serverDate()
  };

  let userId;
  if (existing) {
    userId = existing._id;
    await users.doc(userId).update({ data: userData });
  } else {
    const addResponse = await users.add({
      data: { ...userData, createdAt: db.serverDate() }
    });
    userId = addResponse._id;
  }

  const saved = { ...userData, _id: userId };
  await writeAudit({
    action: isAdmin ? 'admin_registered' : 'registration_submitted',
    actorOpenId: openid,
    targetUserId: userId
  });
  const [profile] = await resolveAvatarUrls([publicProfile(saved)]);
  return result({ profile });
}

async function listPending(openid) {
  const admin = await requireAdmin(openid);
  if (!admin) return failure('FORBIDDEN', '仅管理员可以查看待审核申请');

  const response = await users.where({ role: 'member', status: 'pending' }).limit(100).get();
  const applications = response.data
    .sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0))
    .map(user => ({
      id: user._id,
      name: user.name,
      game: user.game,
      avatarUrl: user.avatarFileId || '',
      avatarText: Array.from(user.name || '?')[0],
      phone: user.phone,
      phoneMasked: maskPhone(user.phone),
      createdAt: user.createdAt
    }));
  return result({ applications: await resolveAvatarUrls(applications) });
}

async function reviewRegistration(openid, event) {
  const admin = await requireAdmin(openid);
  if (!admin) return failure('FORBIDDEN', '仅管理员可以审核成员申请');

  const userId = cleanText(event.userId, 64);
  const decision = event.decision;
  const reason = cleanText(event.reason, 100);
  if (!userId || !['approve', 'reject'].includes(decision)) {
    return failure('INVALID_REQUEST', '审核参数不正确');
  }
  if (decision === 'reject' && !reason) {
    return failure('REASON_REQUIRED', '退回申请时必须填写原因');
  }

  const response = await users.doc(userId).get();
  const applicant = response.data;
  if (!applicant || applicant.role !== 'member' || applicant.status !== 'pending') {
    return failure('STATUS_CHANGED', '申请状态已经发生变化');
  }

  const status = decision === 'approve' ? 'approved' : 'rejected';
  await users.doc(userId).update({
    data: {
      status,
      rejectReason: decision === 'reject' ? reason : '',
      reviewedBy: admin._id,
      reviewedAt: db.serverDate(),
      updatedAt: db.serverDate()
    }
  });
  await writeAudit({
    action: decision === 'approve' ? 'registration_approved' : 'registration_rejected',
    actorUserId: admin._id,
    targetUserId: userId,
    reason: decision === 'reject' ? reason : ''
  });
  return result({ status });
}

async function listMembers(openid) {
  const admin = await requireAdmin(openid);
  if (!admin) return failure('FORBIDDEN', '无权查看成员资料');

  const response = await users.where({ status: 'approved' }).limit(200).get();
  const members = response.data
    .sort((a, b) => {
      if (a.role !== b.role) return a.role === 'admin' ? -1 : 1;
      return new Date(b.reviewedAt || b.createdAt || 0) - new Date(a.reviewedAt || a.createdAt || 0);
    })
    .map(member => ({
      id: member._id,
      name: member.name,
      game: member.game,
      phone: member.phone,
      role: member.role,
      avatarUrl: member.avatarFileId || '',
      avatarText: Array.from(member.name || '?')[0],
      joinedAt: member.reviewedAt || member.createdAt || null
    }));
  return result({ members: await resolveAvatarUrls(members) });
}

async function deleteMember(openid, event) {
  const admin = await requireAdmin(openid);
  if (!admin) return failure('FORBIDDEN', '无权删除成员');

  const userId = cleanText(event.userId, 64);
  if (!userId) return failure('INVALID_REQUEST', '成员参数不正确');

  const response = await users.doc(userId).get();
  const member = response.data;
  if (!member || member.role !== 'member' || member.status !== 'approved') {
    return failure('STATUS_CHANGED', '成员状态已经发生变化');
  }

  await users.doc(userId).update({
    data: {
      status: 'deleted',
      deletedBy: admin._id,
      deletedAt: db.serverDate(),
      updatedAt: db.serverDate()
    }
  });
  await writeAudit({
    action: 'member_deleted',
    actorUserId: admin._id,
    targetUserId: userId
  });
  return result({ userId });
}

async function listOrders(openid) {
  const user = await findUserByOpenId(openid);
  if (!user || user.status !== 'approved') {
    return failure('FORBIDDEN', '审核通过后才能查看订单');
  }

  const response = user.role === 'admin'
    ? await orders.limit(200).get()
    : await orders.where({ userId: user._id }).limit(200).get();
  const visibleOrders = response.data
    .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
    .map(publicOrder);
  return result({ orders: visibleOrders });
}

async function submitOrder(openid, event) {
  const user = await findUserByOpenId(openid);
  if (!user || user.status !== 'approved' || user.role !== 'member') {
    return failure('FORBIDDEN', '仅审核通过的成员可以提交付款记录');
  }

  const amountCents = Number(event.amountCents);
  const note = cleanText(event.note, 100);
  if (!Number.isSafeInteger(amountCents) || amountCents <= 0 || amountCents > 100000000) {
    return failure('INVALID_AMOUNT', '付款金额不正确');
  }

  let addResponse;
  try {
    addResponse = await orders.add({
      data: {
        userId: user._id,
        memberName: user.name,
        amountCents,
        date: chinaDateString(),
        status: 'pending',
        note,
        createdAt: db.serverDate()
      }
    });
  } catch (error) {
    console.error('submitOrder write failed', error);
    return orderWriteFailure(error);
  }
  await writeAudit({
    action: 'order_submitted',
    actorUserId: user._id,
    targetOrderId: addResponse._id
  });
  return result({ orderId: addResponse._id });
}

async function reviewOrder(openid, event) {
  const admin = await requireAdmin(openid);
  if (!admin) return failure('FORBIDDEN', '仅管理员可以审核付款记录');

  const orderId = cleanText(event.orderId, 64);
  const decision = event.decision;
  if (!orderId || !['confirm', 'reject'].includes(decision)) {
    return failure('INVALID_REQUEST', '审核参数不正确');
  }

  const response = await orders.doc(orderId).get();
  const order = response.data;
  if (!order || order.status !== 'pending') {
    return failure('STATUS_CHANGED', '订单状态已经发生变化');
  }

  const status = decision === 'confirm' ? 'paid' : 'rejected';
  await orders.doc(orderId).update({
    data: {
      status,
      reviewedBy: admin._id,
      reviewedAt: db.serverDate()
    }
  });
  await writeAudit({
    action: decision === 'confirm' ? 'order_confirmed' : 'order_rejected',
    actorUserId: admin._id,
    targetOrderId: orderId
  });
  return result({ status });
}

async function getLeaderboard(openid, event) {
  const currentUser = await findUserByOpenId(openid);
  if (!currentUser || currentUser.status !== 'approved') {
    return failure('FORBIDDEN', '审核通过后才能查看排行榜');
  }

  const startDate = cleanText(event.startDate, 10);
  const endDate = cleanText(event.endDate, 10);
  const datePattern = /^\d{4}-\d{2}-\d{2}$/;
  if (!datePattern.test(startDate) || !datePattern.test(endDate) || startDate > endDate) {
    return failure('INVALID_DATE_RANGE', '统计日期范围不正确');
  }

  const [memberResponse, orderResponse] = await Promise.all([
    users.where({ role: 'member', status: 'approved' }).limit(200).get(),
    orders.where({ status: 'paid' }).limit(1000).get()
  ]);
  const totals = {};
  orderResponse.data
    .filter(order => order.date >= startDate && order.date <= endDate)
    .forEach(order => {
      totals[order.userId] = (totals[order.userId] || 0) + Number(order.amountCents || 0);
    });
  const rankings = memberResponse.data
    .map(member => ({
      id: member._id,
      name: member.name,
      avatarUrl: member.avatarFileId || '',
      avatarText: Array.from(member.name || '?')[0],
      game: member.game,
      amountCents: totals[member._id] || 0
    }))
    .sort((a, b) => b.amountCents - a.amountCents || a.name.localeCompare(b.name));
  return result({ rankings: await resolveAvatarUrls(rankings) });
}

exports.main = async event => {
  const { OPENID } = cloud.getWXContext();
  if (!OPENID) return failure('UNAUTHORIZED', '无法识别当前微信用户');

  try {
    switch (event.action) {
      case 'getProfile':
        return await getProfile(OPENID);
      case 'register':
        return await register(OPENID, event);
      case 'listPending':
        return await listPending(OPENID);
      case 'reviewRegistration':
        return await reviewRegistration(OPENID, event);
      case 'listMembers':
        return await listMembers(OPENID);
      case 'deleteMember':
        return await deleteMember(OPENID, event);
      case 'listOrders':
        return await listOrders(OPENID);
      case 'submitOrder':
        return await submitOrder(OPENID, event);
      case 'reviewOrder':
        return await reviewOrder(OPENID, event);
      case 'getLeaderboard':
        return await getLeaderboard(OPENID, event);
      default:
        return failure('UNKNOWN_ACTION', '不支持的操作');
    }
  } catch (error) {
    console.error('companionApi failed', error);
    return failure('SERVER_ERROR', '服务暂时不可用，请稍后重试');
  }
};
