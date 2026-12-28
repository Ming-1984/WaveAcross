# 在自己的电脑运行 Pi，供组织地图查询

成员的 Pi 与模型登录保留在个人电脑。成员在网页输入桥接令牌，组织服务在测试或提问时用它访问所选连接。组织管理员为此成员分配一个 SSH 转发端口，并把它绑定到该成员的 WaveAcross 账号。真正提问时，个人 Pi 会将获准的材料交给所选模型。

```text
组织端 WaveAcross → 127.0.0.1:19444 → 已授权 SSH 通道 → 成员电脑 127.0.0.1:8844 → 个人 Pi
```

## 组织管理员准备

1. 选择已有且获准供成员连接的 SSH 主机。该主机须能与 WaveAcross 共享同一个受信的回环网络环境。本例中，管理员为成员林分配专用 SSH 账号 `wa-lin` 和回环端口 `19444`。组织主机负责隔离本地运行的程序及保留分配的端口，避免其他本地进程冒用。
2. 将林的个人 SSH 公钥登记在该账号的 `authorized_keys`，将组织主机的 SSH 主机密钥或已核对的指纹交给林。SSH 私钥、WaveAcross 成员登录授权、Pi 桥接 token 分别由其持有人保管。
3. 在管理员维护的 OpenSSH 服务配置中，将以下 `Match` 块作为该专用账号的限制。每位成员分配自己的账号与端口。配置应用前，管理员可用 `sshd -t` 核对目标系统配置，再按照本组织的 SSH 运维流程启用。此处的 `MaxSessions 0` 允许转发并关闭 shell、登录和 SFTP 会话。[OpenSSH 服务端转发限制](https://man.openbsd.org/sshd_config#PermitListen) · [OpenSSH 会话限制](https://man.openbsd.org/sshd_config#MaxSessions)

```text
Match User wa-lin
    AuthenticationMethods publickey
    AllowTcpForwarding remote
    PermitListen 127.0.0.1:19444
    GatewayPorts no
    ClientAliveInterval 30
    ClientAliveCountMax 3
    AllowStreamLocalForwarding no
    AllowAgentForwarding no
    PermitTunnel no
    PermitTTY no
    X11Forwarding no
    MaxSessions 0
Match all
```

4. 在 WaveAcross 服务的现有 `OM_HARNESSES` 数组中加入此条配置，保留原有成员的条目。将 `account-A` 和组织键换成部署中的真实值。服务重新启动后只有受绑定的账号在指定组织内能看到它。

```json
{"id":"lin-personal-pi","label":"我的电脑 · Pi","port":19444,"actor":"account-A","org":"research"}
```

## 成员连接

1. 在个人电脑启动[个人 Pi 桥](../README.md#个人模型与自带-harness)，监听 `127.0.0.1:8844`。在自己的 SSH 客户端中使用管理员提供的主机地址与主机公钥记录。
2. 在另一个终端执行下列命令，将 `ssh.example.org`、身份文件和端口换成自己获分配的值。SSH 结束时，这次转发随会话关闭。两个端口都显式绑定到回环地址。[OpenSSH 远程转发](https://man.openbsd.org/ssh#R) · [转发启动失败时退出](https://man.openbsd.org/ssh_config#ExitOnForwardFailure)

```text
ssh -N -T -o StrictHostKeyChecking=yes -o IdentitiesOnly=yes -o ExitOnForwardFailure=yes -o ServerAliveInterval=30 -o ServerAliveCountMax=3 -i PATH_TO_MEMBER_KEY -R 127.0.0.1:19444:127.0.0.1:8844 wa-lin@ssh.example.org
```

3. 在 WaveAcross 中选择组织，打开个人连接设置，选择“我的电脑 · Pi”，模型填写 `pi`，token 填个人 Pi 桥显示的值。“测试连接”仅发送固定测试记录。希望检索真实组织资料时再授权发送选摘。这个通道专供模型查询，成员打开组织网站仍需部署已提供的受权浏览器入口。

如果 SSH 启动时报端口已占用，第二个连接会退出。检查是否已有自己启动的通道，或请管理员重新分配唯一端口并同步更新命名连接。如果隧道仍在但 Pi 已关闭，SSH 进程可能继续运行，在网页中“测试连接”可核对整个路径。SSH 通道或个人桥下线时，实际查询会提示服务暂不可用并显示仍能读取的本地检索结果。移除成员时，组织管理员应同时撤销其 SSH 转发授权、结束已有 SSH 会话并移除其 WaveAcross 命名连接。

## 隔离验收

已用 Windows OpenSSH 9.5p2 客户端和临时 AsyncSSH 2.25.0 服务端验证远程 TCP 转发，SSH 两端运行在同机不同进程，使用临时主机密钥和测试账号。WaveAcross 经专用端口向真实 Pi SDK 提问，得到带 B-03 出处的回答。第二个 SSH 客户端尝试占用同一端口，启动失败。关闭原通道后，原成员看到本机可读摘录与连接不可用的提示，另一成员独立的 Pi 连接仍可用。模型响应为隔离的流式样本。生产 SSH 主机的配置生效、跨机器网络与实际模型账号仍须在目标部署验收。[测试代码](check_forward.py) · [AsyncSSH 指定监听地址与端口](https://asyncssh.readthedocs.io/en/latest/api.html#asyncssh.SSHServer.server_requested)

复现需要 OpenSSH 客户端和已安装的 Pi 桥依赖。在临时 Python 虚拟环境执行 `python -m pip install asyncssh==2.25.0`，然后在项目根目录执行 `python -B apps/workbench/pi-harness/check_forward.py`。脚本使用回环地址与临时文件，结束时关闭测试进程及端口。
