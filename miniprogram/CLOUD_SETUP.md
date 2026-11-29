# 微信云开发配置

当前小程序使用微信 OpenID 识别账号，成员手动填写手机号并提交注册申请，由管理员审核后进入系统。

## 准备条件

1. 项目 AppID 已配置为 `wx41d6c601999d2cdb`。
2. 云开发环境 ID 已配置为 `cloud1-d6gnjipg22da3b2a3`。
3. 在云数据库中创建 `users`、`orders` 和 `audit_logs` 三个集合。三个集合都禁止小程序端直接读写，所有操作只允许通过云函数。
4. 在 `companionApi` 云函数中配置环境变量 `ADMIN_OPENID`，值为首位管理员的微信 OpenID。
5. 右键 `cloudfunctions/companionApi`，选择“上传并部署：云端安装依赖”。

## 首位管理员

设置了 `ADMIN_OPENID` 后，对应微信用户首次注册时会自动成为已审核管理员。其他用户注册后状态为 `pending`，必须由管理员审核。

手机号是用户手动填写的信息，系统只做格式和重复校验，不代表已经验证号码归属。不要使用手机号判断管理员身份，也不要把管理员 OpenID、AppSecret 或其他密钥写入小程序前端代码或提交到仓库。

## 云函数操作

- `getProfile`：读取当前微信用户的注册及审核状态。
- `register`：使用用户填写的手机号创建注册申请。
- `listPending`：管理员查看待审核申请。
- `reviewRegistration`：管理员通过或退回申请。
- `listMembers` / `deleteMember`：查看成员资料和停用成员账号。
- `listOrders` / `submitOrder` / `reviewOrder`：读取、提交和审核付款记录。
- `getLeaderboard`：按日期范围统计云端排行榜。

注册页使用微信头像昵称填写能力：头像会上传到当前 CloudBase 存储，云数据库只保存文件 ID；昵称由用户主动选择或填写。
