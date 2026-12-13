# P1-16：站外探针调度与告警分流

`scripts/monitor-public-watch.cjs` 给[站外 HTTPS 探针](P1-16-public-probe.md)增加跨进程计数和心跳检查。它每次执行一轮，只向标准输出写一行 JSON；**不安装任务、不发消息、不需要通知密钥**。如果平台已对单次探针做连续计数，二选一，不串联两套阈值。

## 离线验收

```sh
node --test scripts/monitor-public.test.cjs scripts/monitor-public-watch.test.cjs
node scripts/monitor-public-watch.cjs --dry-run
```

演练只在内存模拟，输出带 `dryRun:true`。四次失败、两次成功只产生一次 `alert`、一次 `recovery`，另展示任务异常与静默。禁止将演练结果接入实际告警或心跳。

## 授权后接入站外调度器

在独立监测机使用同版本的两个脚本和 Node.js 22。不加载应用配置。预发、正式各用独立任务和目录：

- `YC_PUBLIC_PROBE_ORIGIN`：经批准的规范 HTTPS 根地址；限制出口，禁止从请求取值。状态绑定该变量的**原样字符串摘要**，连尾部斜杠都不要变。
- `YC_PUBLIC_WATCH_DIR`：预先创建、仅任务账号可写的本地持久目录绝对路径，不使用链接、公共目录或应用目录。每个环境单独一份，心跳读取方只需读权限。

| 时机 | 命令 | 用途 |
| --- | --- | --- |
| 首次人工执行一次 | `node scripts/monitor-public-watch.cjs --start` | 实际探测并记录首个样本，不覆盖已有状态 |
| 每 30 秒，硬超时 10 秒，不并发、不重试 | `node scripts/monitor-public-watch.cjs --sample` | 实际探测并原子更新 `public-watch.json` |
| 另一个独立任务每 30 秒 | `node scripts/monitor-public-watch.cjs --heartbeat` | 仅读最后有效采样时间，不请求网站、不更新心跳 |

**退出 0 仅表示任务有效，不表示网站健康。** 按以下规则消费非演练结果：

- `route:site`：连续 3 轮异常发 `alert`，事件打开后连续 2 轮成功发 `recovery`。中间的 `sample` 仅记录；每轮用 `open` 与平台事件状态对账，以便进程在落盘后、输出前中断时补报。按环境和站点去重，保留 `home`、`health` 诊断字段。
- `route:monitor`（退出 2）：配置、任务或状态异常为 `monitor_failed`，超过 120 秒无有效样本为 `monitor_silent`。转监控平台负责人，不代表网站故障或恢复。任务硬超时、非预期退出、无效输出同样处理。独立平台还需按**收到有效采样结果**的时间监控静默，防止执行机整体停机；心跳命令本身不算采样。
- `route:none`：普通样本或心跳正常。两次采样间隔不足 20 秒拒收，超过 45 秒清零连续次数但保留已打开的事件。任务异常不写入站点样本。

状态缺失、异常或目标变化时停止写入，不自动重置。异常中断留下 `public-watch.json.next` 时，先停调度、确认没有写入者、保存现场并核对已提交状态，再移走残留文件、恢复采样；不要用重跑初始化代替排障。新环境先核对旧事件，再用新目录。

上线验收仍须按[演练手册](P1-16-public-probe.md)配置批准的通知通道和升级策略，在预发验证故障、恢复、任务中断、实际收件及脱敏回执。上述输出不是送达证明。
