function callApi(action, data = {}) {
  return wx.cloud.callFunction({
    name: 'companionApi',
    data: { action, ...data }
  }).then(response => {
    const result = response.result || {};
    if (!result.ok) {
      const error = new Error(result.message || '服务暂时不可用');
      error.code = result.code || 'UNKNOWN_ERROR';
      throw error;
    }
    return result;
  });
}

function showError(error, fallback = '操作失败，请稍后重试') {
  wx.showToast({
    title: error && error.message ? error.message : fallback,
    icon: 'none'
  });
}

function moneyFromCents(value) {
  return (Number(value || 0) / 100).toFixed(2);
}

function parseAmountToCents(value) {
  const text = String(value || '').trim();
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null;
  const cents = Math.round(Number(text) * 100);
  return Number.isSafeInteger(cents) && cents > 0 ? cents : null;
}

function formatChinaDateTime(value) {
  if (!value) return '';
  const timestamp = new Date(value).getTime();
  if (!Number.isFinite(timestamp)) return '';
  return new Date(timestamp + 8 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 19)
    .replace('T', ' ');
}

async function resolveCloudImages(items, field = 'avatarUrl') {
  const list = Array.isArray(items) ? items : [];
  const fileIds = [...new Set(list
    .map(item => item && item[field])
    .filter(value => typeof value === 'string' && value.startsWith('cloud://')))];
  if (!fileIds.length) return list;

  const urlByFileId = {};
  try {
    for (let index = 0; index < fileIds.length; index += 50) {
      const response = await wx.cloud.getTempFileURL({
        fileList: fileIds.slice(index, index + 50)
      });
      (response.fileList || []).forEach(file => {
        if (file.fileID && file.tempFileURL) urlByFileId[file.fileID] = file.tempFileURL;
      });
    }
  } catch (error) {
    console.error('getTempFileURL failed', error);
  }

  return list.map(item => {
    const value = item && item[field];
    if (typeof value !== 'string' || !value.startsWith('cloud://')) return item;
    return { ...item, [field]: urlByFileId[value] || '' };
  });
}

module.exports = {
  callApi,
  showError,
  moneyFromCents,
  parseAmountToCents,
  formatChinaDateTime,
  resolveCloudImages
};
