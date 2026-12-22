<div align="center">

<img src="docs/images/logo.svg" width="96" alt="Lerd Glance">

# Lerd Glance

**在 GNOME 顶栏中，一眼掌握你的 lerd PHP 开发环境**

[![License](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
[![GNOME Shell](https://img.shields.io/badge/GNOME%20Shell-48%20--%2051-4A86CF?logo=gnome&logoColor=white)](https://www.gnome.org)
[![lerd](https://img.shields.io/badge/lerd-lerd.sh-ff2d20)](https://lerd.sh)

[English](README.md) | **简体中文**

[功能特性](#-功能特性) · [界面预览](#-界面预览) · [快速开始](#-快速开始) · [配置](#️-配置) · [常见问题](#-常见问题)

<br>

<picture><source media="(prefers-color-scheme: light)" srcset="docs/images/columns-rich-light.png"><img src="docs/images/columns-rich.png" width="734" alt="Lerd Glance 三栏视图"></picture>

</div>

## ✨ 功能特性

| | 功能 | 说明 |
|:---:|---|---|
| 🔴 | **安静的顶栏** | 仅在出现问题时显示圆点：黄色表示警告，红色表示 nginx 或 lerd 已停止 |
| 🔀 | **两种视图** | 紧凑表格或三栏布局，自动记住你的选择 |
| 🌐 | **站点** | 显示每个站点的状态、PHP 版本和 Worker，点击即可打开 |
| 🗄️ | **服务** | 显示状态、版本和端口，Worker 单元按站点分组 |
| ⚙️ | **Worker** | 统计 Queue、Horizon、Schedule、Reverb、Stripe 和框架 Worker 的运行数与总数，并可启动或停止，包括从未运行过的 Worker |
| 📊 | **资源占用** | CPU、内存、占主机内存的比例以及容器数量 |
| 🩺 | **健康状态** | 检查 nginx、DNS、watcher、PHP 和 Node，列出问题并提供修复按钮 |
| 🧹 | **磁盘清理** | 回收磁盘空间，执行前始终需要确认 |
| 🌗 | **浅色与深色** | 跟随 GNOME Shell 的外观样式 |

## 📸 界面预览

<div align="center">

### 表格视图

<picture><source media="(prefers-color-scheme: light)" srcset="docs/images/table-rich-light.png"><img src="docs/images/table-rich.png" width="300" alt="表格视图"></picture>

### 各种状态

| 需要注意 | 行内操作 |
|:---:|:---:|
| <img src="docs/images/table-problems.png" width="300" alt="需要注意"> | <img src="docs/images/hover-actions.png" width="300" alt="行内操作"> |
| **操作失败** | **暂无站点** |
| <img src="docs/images/action-failed-tooltip.png" width="300" alt="操作失败"> | <img src="docs/images/table-empty.png" width="300" alt="暂无站点"> |

### 顶栏与悬停提示

<img src="docs/images/tooltip.png" width="420" alt="顶栏与悬停提示">

</div>

## 🚀 快速开始

**环境要求：** GNOME Shell 48 或更高版本，并在同一台电脑上运行 [lerd](https://lerd.sh)。

**1. 安装**

```sh
git clone https://github.com/tristonarmstrong/lerd-gnome-glance.git
cd lerd-gnome-glance
make install
```

**2. 注销并重新登录**

**3. 启用扩展**

```sh
gnome-extensions enable lerd-glance@tristonarmstrong.github.io
```

## 🖱️ 使用说明

| 操作 | 效果 |
|---|---|
| 悬停在图标上 | 显示数量统计、CPU、内存和问题列表 |
| 点击图标 | 打开弹窗并刷新 |
| <kbd>V</kbd> | 切换视图 |
| <kbd>Tab</kbd> | 在各行和按钮之间移动 |
| <kbd>Esc</kbd> | 关闭弹窗 |
| 悬停在某一行上 | 显示操作按钮：重启、暂停、启动、停止 |
| 点击站点 | 在浏览器中打开该站点 |

lerd 执行操作时会显示加载动画。按钮变红表示 lerd 拒绝了请求，悬停即可查看原因。

> [!WARNING]
> **磁盘清理(Clean up)** 会删除本机的容器镜像，包括其他工具遗留的镜像。

## ⚙️ 配置

```sh
gnome-extensions prefs lerd-glance@tristonarmstrong.github.io
```

| 设置项 | 默认值 |
|---|---|
| API 地址 | `http://127.0.0.1:7073` |
| 控制面板地址 | `http://lerd.localhost` |
| 视图 | 紧凑表格 |
| 弹窗关闭时的刷新间隔 | 30 秒 |
| 弹窗打开时的刷新间隔 | 5 秒 |

## 🔒 隐私

本扩展只与设置中的 lerd 地址通信，不发送任何遥测数据。在你点击按钮之前，它不会更改任何内容。

## 🛠️ 开发

```sh
make test   # 单元测试,需要 bun
make mock   # 在 7099 端口启动模拟的 lerd
make pack   # 在 dist/ 中生成 zip 包
```

> [!CAUTION]
> 请勿对真实的 lerd 测试操作。将 API 地址设为 `http://127.0.0.1:7099` 即可使用模拟服务。

<details>
<summary><b>项目结构</b></summary>

```text
├── extension.js      入口文件
├── prefs.js          设置窗口
├── lib/
│   ├── model.js      将 lerd API 数据转换为显示数据
│   ├── actions.js    将行操作转换为请求
│   ├── client.js     HTTP 通信
│   ├── indicator.js  轮询、操作状态与弹窗
│   ├── sections.js   卡片
│   └── views/        表格视图与三栏视图
├── test/             单元测试
└── tools/            模拟服务与示例数据
```

</details>

<details>
<summary><b>模拟服务的状态</b></summary>

使用 `make mock SCENARIO=problems` 选择状态。可选值为 `healthy-rich`、`problems`、`stopped-workers`、`empty` 和 `down`。

在运行过程中切换状态：
```sh
curl -X POST http://127.0.0.1:7099/__control -d '{"scenario":"empty","post":"refuse"}'
```

`post` 可选值为 `ok`、`slow`、`refuse` 或 `slowRefuse`。

</details>

## ❓ 常见问题

<details>
<summary><b>GNOME 提示扩展不存在</b></summary>

执行 `make install` 后，请注销并重新登录。在 Wayland 下，GNOME Shell 只在登录时查找新扩展。

</details>

<details>
<summary><b>弹窗提示 lerd is not running</b></summary>

请运行 `lerd start`。如果 lerd 使用其他端口，请在设置中修改 API 地址。

</details>

<details>
<summary><b>在哪些 GNOME 版本上测试过？</b></summary>

目前仅在 GNOME Shell 51 上测试过。48 至 50 版本已列入支持范围，但尚未测试。如遇问题，欢迎提交 issue。

</details>

<details>
<summary><b>如何卸载？</b></summary>

```sh
gnome-extensions uninstall lerd-glance@tristonarmstrong.github.io
```

</details>

## 🙏 致谢

本项目是 George Dumitrescu 的 [lerd Glance for Omarchy](https://github.com/lerd-env/lerd-omarchy-glance) 的 GNOME 移植版，原始设计与逻辑均出自他手。同时感谢 [lerd](https://github.com/lerd-env/lerd) 项目。

## 📄 许可证

[MIT](LICENSE)
