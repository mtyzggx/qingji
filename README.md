# 轻记 (`qingji`)

专为 iOS Safari「添加到主屏幕（Standalone PWA）」深度打磨的个人极简记账应用。

- **当前版本**：`v1.0.0`
- **在线体验 / 安装地址**：https://mtyzggx.github.io/qingji/
- **云端同步路径**：GitHub 私有仓库 `pwa-data` -> `qingji/qingji.json`

## 核心特性

- **Local-First 秒开体验**：数据直读本地存储 + IndexedDB 镜像备份 + App Shell Service Worker，离线秒开零阻塞。
- **3 秒记一笔 & 极简补记选时**：类 iOS Bottom Sheet、内置分整数精度计算器键盘、常驻「今天 / 昨天 / 前天」胶囊与紧凑型迷你月历 + 快捷时段浮层。
- **一键导入外部账单 & 自动分类**：支持微信支付、支付宝（自动识别 UTF-8 / GB18030 防乱码）、钱迹、鲨鱼记账、一木记账、Timi 及通用 CSV / Excel / JSON，内置高频中文商户自动分类、中性交易过滤、双指纹去重与批次一键撤销。
- **日历、统计与预算**：消费热力月历、手写响应式 SVG 分类环形图与月/年趋势图、分类下钻明细、月度总预算与分类子预算。
- **自定义分类 & 周期固定账单**：统一线性矢量图标体系；周期账单支持 28/29/30/31 日月末对齐与唯一幂等键防重入账。
- **GitHub 私有仓库异步同步**：首屏渲染后 1.5s 静默检查、变更防抖 3.5s 后台推送，基于记录级 `id` + `updatedAt` + `deletedAt` 安全增量合并，仅读写 `qingji/qingji.json`。

## 本地开发

```bash
npm install
npm run dev
npm run typecheck
npm test
npm run build
```
