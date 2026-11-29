# 微信云开发配置

当前云函数只负责第一阶段的微信身份、手机号注册和管理员审核。前端页面尚未切换到云端登录。

## 准备条件

1. 项目 AppID 已配置为 `wx41d6c601999d2cdb`。
2. 云开发环境 ID 已配置为 `cloud1-d6gnjipg22da3b2a3`。
3. 在云数据库中创建 `users`、`orders` 和 `audit_logs` 三个集合。三个集合都禁止小程序端直接读写，所有操作只允许通过云函数。
4. 在 `companionApi` 云函数中配置环境变量 `ADMIN_PHONE`，值为首位管理员的完整手机号。
5. 右键 `cloudfunctions/companionApi`，选择“上传并部署：云端安装依赖”。

## 首位管理员

设置了 `ADMIN_PHONE` 后，该手机号首次通过微信授权注册时会自动成为已审核管理员。其他手机号注册后状态为 `pending`，必须由管理员审核。

不要把管理员手机号、AppSecret 或其他密钥写入小程序前端代码或提交到仓库。

## 云函数操作

- `getProfile`：读取当前微信用户的注册及审核状态。
- `register`：使用微信手机号动态凭证创建注册申请。
- `listPending`：管理员查看待审核申请。
- `reviewRegistration`：管理员通过或退回申请。
- `listOrders` / `submitOrder` / `reviewOrder`：读取、提交和审核付款记录。
- `getLeaderboard`：按日期范围统计云端排行榜。

注册页使用微信头像昵称填写能力：头像会上传到当前 CloudBase 存储，云数据库只保存文件 ID；昵称由用户主动选择或填写。
