# AliceLab · 计算机组成原理 AI 实验室
> 将 AI 助教、可编辑汇编、可执行模型计算机与数据通路演示融为一个 VS Code 风格的教学工作区。

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE) · v1.1 · 无需 npm 依赖

## 启动
- **直接打开**：浏览器打开 `dist/index.html`。无需 npm 安装、也无需 API Key 即可运行所有教学实验。
- **本地 Web 服务器（推荐）**：Python 3.10+，运行 `python serve.py`，浏览器会打开 http://127.0.0.1:8765/ 。
  - 不自动启动浏览器：`python serve.py --no-open`
  - 修改端口：`python serve.py --port 8080`
- **部署到静态网站**：发布 `dist/` 即可。无需后端依赖。
- **测试**：使用 Node.js 20+ 运行 `node --test tests/engine.test.cjs`，使用 Python 3.10+ 运行 `python tests/proxy_test.py`。

## 12 个教学场景

基础运算：加法 12+7、减法 9−14、加法进位 FFFF+1、补码与溢出、位运算与移位。
程序控制：无条件 JMP、条件成立、不成立、倒计时 3→1、累加求和 1–5。
存储与数据：存储器读写、机器码与数据段。

## 使用路径
1. 左侧按「基础运算 / 程序控制 / 存储与数据」选择 12 个预设场景，可通过名称或指令搜索。每个场景具有目标、观察问题、预期结果；执行到 HALT 后根据实际 CPU 状态自动验收。选择场景将装载其代码，请先下载保存自己的自定义代码。
2. 点击“微步”：每次进入 IF、ID、EX、MEM、WB 中的一个阶段，源代码行、数据通路、寄存器/总线与轨迹实时同步。
3. “单步”执行至当前指令退休；运行滑块自动执行，点击行号设置断点；回退恢复最近的微步状态，复位重新装载源码。
4. 底部切换主存、输出、指令解码，支持十六进制、十进制、二进制寄存器观察和导出 JSON 轨迹。
5. AI 助教：右侧选择提问或生成/修改代码。未配置模型时，明确标识“本地演示”，可试用预设教学提示及求和/内存/位运算代码案例。配置真实模型后，AI 获得当前源码、寄存器、指令阶段、近七条微操作等上下文。
6. 生成或修改代码时，模型必须返回完整 A16 源码的 JSON 提案，通过汇编检查后进入红绿差异审阅。**接受**才写入并重新装载；拒绝保持旧代码，撤销可恢复最近一次接受的修改。

## AI API 配置
右上角齿轮或助教面板“配置模型”，输入兼容 Chat Completions 的地址、模型名和 API Key。地址例如：
- OpenAI-compatible：`https://你的服务/v1`
- DeepSeek-compatible：`https://api.deepseek.com`（模型名按你的服务可用列表填写）
- 其他兼容 API：填相应 base URL 或完整 `/chat/completions` 地址。

在真实请求前先点“测试连接”。API Key 只保存在页面内存中，不写入文件或浏览器持久存储；base URL 与模型名可保存。发送时源码、运行状态与问题会传给指定模型服务，可能产生费用。不要填写不可信服务或在共享的投影设备暴露密钥。真实 API 通路未使用个人密钥做外部计费测试；项目测试使用模拟 Chat Completions 响应。

若供应商不允许浏览器跨域调用，使用 `python serve.py` 后勾选“使用本地代理”。代理仅监听 127.0.0.1，检查 Origin/Host，仅转发指定 Chat Completions 路径，拒绝跨站请求和重定向，不保存密钥。静态托管端不提供代理；不能保证所有第三方端点的浏览器 CORS 策略兼容。

## 平台边界
A16 是原创的课程级抽象模型，不是 RISC-V、x86 或真实微架构。固定 16 位指令、16 位数据、8 位字地址、8 个可写通用寄存器、256 字统一主存；五阶段顺序执行，非流水线。IF/ID/EX/MEM/WB 帮助观察每条指令；这里的微周期是教学阶段，不是严格的硬件时钟周期。未实现中断、缓存、特权级、流水线冒险或 C 编译器。

## 工程目录
- `dist/engine.js` —— 汇编器、译码器、ALU 与 CPU 状态机。
- `dist/agent.js` —— OpenAI-compatible API、教学上下文、JSON 代码提案、LCS 红绿差异及本地提示。
- `dist/app.js` —— 浏览器事件、可视化、运行控制与编辑器。
- `dist/index.html`, `dist/styles.css` —— 响应式 VS Code 灵感界面，无 CDN。
- `serve.py` —— 本机服务器与可选 API 代理。
- `tests/` —— 自动化单元/集成测试。
- `docs/` —— 设计说明、验收流程与指令集。
- `skill/` —— 可独立安装的 Agent Skill。

## 设计参考（仅借鉴交互和教学思想，代码为原创）
- [Ripes](https://github.com/mortbopet/ripes)：数据通路、汇编与模拟状态联动。
- [CPUlator](https://cpulator.01xz.net/doc/)：浏览器内寄存器、存储器与单步调试。
- [VS Code Review Code Edits](https://code.visualstudio.com/docs/agents/run/review-code-edits)：AI 编辑后审阅差异，并保留/撤销。

本项目的界面和 A16 实现为独立编写；不依赖上述项目代码、商标图形或运行环境。

## 开源许可

本项目采用 [MIT License](LICENSE)。请勿提交 API Key、真实会话、个人数据或含密钥的配置。
