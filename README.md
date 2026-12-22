<div align="center">

<img src="docs/images/logo.svg" width="96" alt="Lerd Glance">

# Lerd Glance

**Your lerd PHP environment at a glance, in the GNOME top bar**

[![License](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
[![GNOME Shell](https://img.shields.io/badge/GNOME%20Shell-48%20--%2051-4A86CF?logo=gnome&logoColor=white)](https://www.gnome.org)
[![lerd](https://img.shields.io/badge/lerd-lerd.sh-ff2d20)](https://lerd.sh)

**English** | [简体中文](README.zh-CN.md)

[Features](#-features) · [Screenshots](#-screenshots) · [Quick start](#-quick-start) · [Settings](#️-settings) · [FAQ](#-faq)

<br>

<picture><source media="(prefers-color-scheme: light)" srcset="docs/images/columns-rich-light.png"><img src="docs/images/columns-rich.png" width="734" alt="Lerd Glance, three-column view"></picture>

</div>

## ✨ Features

| | Feature | Description |
|:---:|---|---|
| 🔴 | **Quiet top bar** | A dot shows only when something is wrong: yellow for a warning, red when nginx or lerd is down |
| 🔀 | **Two views** | A compact table or three columns. The extension remembers your choice |
| 🌐 | **Sites** | State, PHP version and workers of each site. Click a site to open it |
| 🗄️ | **Services** | Status, version and port. Worker units are grouped by site |
| ⚙️ | **Workers** | Running and total counts for Queue, Horizon, Schedule, Reverb, Stripe and framework workers. Start or stop them, even if they never ran |
| 📊 | **Resources** | CPU, memory, share of host memory and container count |
| 🩺 | **Health** | nginx, DNS, watcher, PHP and Node, with a list of problems and a Heal button |
| 🧹 | **Clean up** | Reclaims disk space. It always asks first |
| 🌗 | **Light and dark** | Follows the GNOME Shell style |

## 📸 Screenshots

<div align="center">

### Table view

<picture><source media="(prefers-color-scheme: light)" srcset="docs/images/table-rich-light.png"><img src="docs/images/table-rich.png" width="300" alt="Table view"></picture>

### States

| Needs attention | Row actions |
|:---:|:---:|
| <img src="docs/images/table-problems.png" width="300" alt="Needs attention"> | <img src="docs/images/hover-actions.png" width="300" alt="Row actions"> |
| **Failed action** | **No sites yet** |
| <img src="docs/images/action-failed-tooltip.png" width="300" alt="Failed action"> | <img src="docs/images/table-empty.png" width="300" alt="No sites yet"> |

### Top bar and tooltip

<img src="docs/images/tooltip.png" width="420" alt="Top bar and tooltip">

</div>

## 🚀 Quick start

**Requirements:** GNOME Shell 48 or later, and [lerd](https://lerd.sh) on the same computer.

**1. Install**

```sh
git clone https://github.com/tristonarmstrong/lerd-gnome-glance.git
cd lerd-gnome-glance
make install
```

**2. Log out and log in again**

**3. Enable**

```sh
gnome-extensions enable lerd-glance@tristonarmstrong.github.io
```

## 🖱️ Usage

| Action | Result |
|---|---|
| Hover the icon | Show counts, CPU, memory and problems |
| Click the icon | Open the popup and refresh |
| <kbd>V</kbd> | Change the view |
| <kbd>Tab</kbd> | Move through rows and buttons |
| <kbd>Esc</kbd> | Close the popup |
| Hover a row | Show its buttons: restart, pause, start, stop |
| Click a site | Open the site in the browser |

A spinner shows while lerd works. A red button shows that lerd refused. Hover it to read the reason.

> [!WARNING]
> **Clean up** removes container images from your computer. This includes images that other tools left behind.

## ⚙️ Settings

```sh
gnome-extensions prefs lerd-glance@tristonarmstrong.github.io
```

| Setting | Default |
|---|---|
| API address | `http://127.0.0.1:7073` |
| Dashboard address | `http://lerd.localhost` |
| View | Dense table |
| Refresh interval while closed | 30 seconds |
| Refresh interval while open | 5 seconds |

## 🔒 Privacy

The extension talks only to the lerd address in your settings. It sends no telemetry. It changes nothing until you press a button.

## 🛠️ Development

```sh
make test   # unit tests, needs bun
make mock   # a fake lerd on port 7099
make pack   # build the zip in dist/
```

> [!CAUTION]
> Do not test actions against a real lerd. Set the API address to `http://127.0.0.1:7099` to use the fake one.

<details>
<summary><b>Project structure</b></summary>

```text
├── extension.js      Entry point
├── prefs.js          Preferences window
├── lib/
│   ├── model.js      lerd API replies to display data
│   ├── actions.js    Rows to requests
│   ├── client.js     HTTP
│   ├── indicator.js  Polling, action state, popup
│   ├── sections.js   Cards
│   └── views/        Table and columns
├── test/             Unit tests
└── tools/            Mock server and sample data
```

</details>

<details>
<summary><b>Mock server states</b></summary>

Select a state with `make mock SCENARIO=problems`. The states are `healthy-rich`, `problems`, `stopped-workers`, `empty` and `down`.

To change the state while it runs:

```sh
curl -X POST http://127.0.0.1:7099/__control -d '{"scenario":"empty","post":"refuse"}'
```

`post` is `ok`, `slow`, `refuse` or `slowRefuse`.

</details>

## ❓ FAQ

<details>
<summary><b>GNOME says that the extension does not exist</b></summary>

Log out and log in again after `make install`. GNOME Shell finds new extensions only at login on Wayland.

</details>

<details>
<summary><b>The popup says that lerd is not running</b></summary>

Run `lerd start`. If lerd uses another port, change the API address in the settings.

</details>

<details>
<summary><b>Which GNOME versions are tested?</b></summary>

GNOME Shell 51. Versions 48 to 50 are listed, but are not tested yet. Please open an issue if you find a problem.

</details>

<details>
<summary><b>How do I remove it?</b></summary>

```sh
gnome-extensions uninstall lerd-glance@tristonarmstrong.github.io
```

</details>

## 🙏 Credits

This is a GNOME port of [lerd Glance for Omarchy](https://github.com/lerd-env/lerd-omarchy-glance) by George Dumitrescu. The original design and logic are his work. Thanks also to the [lerd](https://github.com/lerd-env/lerd) project.

## 📄 License

[MIT](LICENSE)
