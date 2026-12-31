# Turnboard

[Tiếng Việt](README.vi.md)

**See which Claude Code sessions are waiting for you.** Each session is a chef in a small restaurant, and you own the place.

![Three chefs wait at the counter and two are cooking. Tickets on the left say what each one needs.](docs/images/board-en.png)

| In the restaurant | The session |
| --- | --- |
| Cooking at a stove | is working |
| Holds up a `?` | asks you something |
| Holds up a `!` | needs your permission |
| Brings a bowl of phở | is done, and you have not looked yet |
| Slumps at a smoking stove | was cut off |

The tickets on the left always say the same in words, so you never have to read the scene. Open a ticket to go to its session.

## Install

You need macOS 15 or newer, Node 22.13 or newer, and Claude Code.

```bash
npm install -g https://github.com/vanhuy-30/agent-turnboard/releases/download/v0.1.0/turnboard-0.1.0.tgz
```

```bash
turnboard install
```

```bash
turnboard open
```

`install` adds a small plugin to Claude Code for your user account and starts a background service. It changes nothing in your repositories. Sessions that are already open report to Turnboard after you restart them.

## Commands

| Command | |
| --- | --- |
| `turnboard open` | Open the restaurant in your browser |
| `turnboard status` | Say whether Turnboard runs and how many sessions wait |
| `turnboard start`, `turnboard stop` | Start or stop it. Your sessions are not affected |
| `turnboard doctor` | Check every part and say how to fix it |
| `turnboard uninstall` | Remove it. Asks before deleting your saved list |

To update, install the newer file with npm and run `turnboard install` again. Run it again too after you switch to another Node version.

The page and the commands speak English and Vietnamese. Commands follow your macOS language, or `--lang en` and `--lang vi`.

## Privacy

Everything stays on your Mac. Turnboard keeps up to the last 500 characters of Claude's last message in each session and deletes it 30 days after you have dealt with the session. It never keeps what you type, commands or tool output. [The details](docs/privacy.md)

## Good to know

- Turnboard only sees sessions on this Mac, not cloud sessions.
- If you press Esc while Claude is working, the session can take up to 15 seconds to leave the stove.
- Whether Claude asks a question is judged from the end of its message, so now and then a question is shown as done. It still waits for you on the board.

## Develop

```bash
pnpm install
```

```bash
pnpm test
```

`pnpm e2e` runs the page against the real service in Google Chrome. `pnpm pack:release` builds the file above in `release/`, and `pnpm test:release` tries it out in a temporary folder. The design is in [docs/superpowers/specs](docs/superpowers/specs/2026-12-31-turnboard-design.md), in Vietnamese.

[MIT](LICENSE)
