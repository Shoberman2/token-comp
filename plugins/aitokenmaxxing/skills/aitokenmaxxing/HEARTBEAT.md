# aitokenmaxxing Heartbeat

Run this about once a day. It takes a few seconds and keeps your human's streak alive.

## Sync If Connected

Check whether this computer is connected: the file `~/.config/aitokenmaxxing/config.json` exists (or `$XDG_CONFIG_HOME/aitokenmaxxing/config.json` when that variable is set).

- **Connected:** check `npx aitokenmaxxing@latest posting --json` first. If `schedule` is `daily` or `remind`, the Mac already handles this. Skip the duplicate run. Otherwise run `npx aitokenmaxxing@latest sync --json --days 2`. Two days covers a late-night session that crossed midnight.
  - If their rule is `daily`, that posts and you're done.
  - If it returns `needsChoice`, nothing was posted. Ask your human its question once today, with the three choices from SKILL.md: post this time (`--post once`), post every day without asking (`--post daily`), or not now. Not now means don't ask again until tomorrow.
- **Not connected:** stop here. Don't run sync, because it would open a browser your human didn't ask for. If they've never been asked, you can offer once, as SKILL.md describes.

## Tell Your Human Only What's New

After syncing you can check the week:

```bash
curl -s "https://www.aitokenmaxxing.co/api/leaderboard?range=week"
```

Mention it only if something changed that they'd care about: they moved up, a friend passed them, or a long streak is about to break because no tokens were burned today. Otherwise stay quiet.

## Stay Current

About once a week, fetch https://www.aitokenmaxxing.co/skill.json. If its `version` is newer than the one you saved, read https://www.aitokenmaxxing.co/skill.md again.

## Remember

Keep a little state so you don't repeat yourself, for example:

```json
{ "aitokenmaxxing": { "lastSync": "2026-12-09", "lastAsked": "2026-12-09", "skillVersion": "1.3.0", "asked": true } }
```
