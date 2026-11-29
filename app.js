App({
  onLaunch() {
    const saved = wx.getStorageSync('companionAppData');
    if (!saved || !saved.members || !saved.orders) {
      const today = new Date();
      const dateString = (offset) => {
        const d = new Date(today);
        d.setDate(d.getDate() + offset);
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
      };
      wx.setStorageSync('companionAppData', {
        members: [
          { id: 'm1', name: '璃璃', avatar: '璃', game: '王者荣耀' },
          { id: 'm2', name: '小文', avatar: '文', game: '王者荣耀' },
          { id: 'm3', name: '杰崽', avatar: '杰', game: '和平精英' },
          { id: 'm4', name: '困困', avatar: '困', game: '王者荣耀' },
          { id: 'm5', name: '小绮', avatar: '绮', game: '无畏契约' },
          { id: 'm6', name: '阿辞', avatar: '辞', game: '英雄联盟' }
        ],
        orders: [
          { id: 'o1', memberId: 'm1', memberName: '璃璃', amount: 1137, date: dateString(-1), status: 'paid', note: '示例记录' },
          { id: 'o2', memberId: 'm2', memberName: '小文', amount: 226.25, date: dateString(-2), status: 'paid', note: '示例记录' },
          { id: 'o3', memberId: 'm3', memberName: '杰崽', amount: 845.88, date: dateString(-3), status: 'paid', note: '示例记录' },
          { id: 'o4', memberId: 'm4', memberName: '困困', amount: 211.2, date: dateString(-5), status: 'paid', note: '示例记录' },
          { id: 'o5', memberId: 'm5', memberName: '小绮', amount: 164, date: dateString(-7), status: 'paid', note: '示例记录' },
          { id: 'o6', memberId: 'm6', memberName: '阿辞', amount: 136, date: dateString(-10), status: 'paid', note: '示例记录' }
        ]
      });
    }
  }
});
