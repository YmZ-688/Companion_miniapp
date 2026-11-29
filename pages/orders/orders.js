const { getData, saveData, money } = require('../../utils/store');

Page({
  data: { members: [], memberIndex: 0, memberName: '', amount: '', note: '', orders: [], pendingCount: 0, showAddMember: false, newMemberName: '', newMemberGame: '' },
  onShow() { this.load(); },
  load() {
    const { members, orders } = getData();
    this.setData({ members, memberName: members[0] ? members[0].name : '', orders: orders.slice().sort((a, b) => b.createdAt - a.createdAt), pendingCount: orders.filter(o => o.status === 'pending').length });
  },
  onMemberChange(e) {
    const memberIndex = Number(e.detail.value);
    this.setData({ memberIndex, memberName: this.data.members[memberIndex].name });
  },
  onAmountInput(e) { this.setData({ amount: e.detail.value }); },
  onNoteInput(e) { this.setData({ note: e.detail.value }); },
  toggleAddMember() { this.setData({ showAddMember: !this.data.showAddMember }); },
  onNewMemberName(e) { this.setData({ newMemberName: e.detail.value }); },
  onNewMemberGame(e) { this.setData({ newMemberGame: e.detail.value }); },
  addMember() {
    const name = this.data.newMemberName.trim();
    if (!name) return wx.showToast({ title: '请输入成员昵称', icon: 'none' });
    const data = getData();
    if (data.members.some(m => m.name === name)) return wx.showToast({ title: '这个昵称已存在', icon: 'none' });
    data.members.push({ id: `m${Date.now()}`, name, avatar: name.slice(0, 1), game: this.data.newMemberGame.trim() || '未设置游戏' });
    saveData(data);
    this.setData({ showAddMember: false, newMemberName: '', newMemberGame: '', memberIndex: data.members.length - 1 });
    this.load();
    this.setData({ memberIndex: data.members.length - 1, memberName: name });
    wx.showToast({ title: '成员已添加', icon: 'success' });
  },
  submitRecord() {
    const amount = Number(this.data.amount);
    if (!this.data.members.length) return wx.showToast({ title: '请先添加成员', icon: 'none' });
    if (!Number.isFinite(amount) || amount <= 0) return wx.showToast({ title: '请输入有效金额', icon: 'none' });
    const member = this.data.members[this.data.memberIndex];
    const d = new Date();
    const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const data = getData();
    data.orders.unshift({ id: `o${Date.now()}`, memberId: member.id, memberName: member.name, amount, date, status: 'pending', note: this.data.note.trim(), createdAt: Date.now() });
    saveData(data);
    this.setData({ amount: '', note: '' });
    this.load();
    wx.showToast({ title: '已提交，等待团长核实', icon: 'none' });
  },
  review(e) {
    const { id, action } = e.currentTarget.dataset;
    const data = getData();
    const order = data.orders.find(item => item.id === id);
    if (!order || order.status !== 'pending') return;
    order.status = action === 'confirm' ? 'paid' : 'rejected';
    order.reviewedAt = Date.now();
    saveData(data);
    this.load();
    wx.showToast({ title: action === 'confirm' ? '已核实并计入榜单' : '已退回记录', icon: 'none' });
  },
  formatAmount(value) { return money(value); }
});
