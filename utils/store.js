const KEY = 'companionAppData';

function getData() {
  return wx.getStorageSync(KEY) || { members: [], orders: [] };
}

function saveData(data) {
  wx.setStorageSync(KEY, data);
}

function money(value) {
  return Number(value || 0).toFixed(2).replace(/\.00$/, '');
}

module.exports = { getData, saveData, money };
