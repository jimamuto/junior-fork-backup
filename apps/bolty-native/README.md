# Bolty desktop preview for Windows

The Rust app uses GPUI for the window, navigation toolbar and full-screen controls. Wry embeds the existing React workspace in Microsoft Edge WebView2. The desktop and browser clients share the same local API, database, bots, computers and routine worker. Changes made through either client affect the same workspace.

## Run the preview

1. Start your existing Bolty deployment and its Codex connector. Check that [the local workspace](http://127.0.0.1:18573/) responds. For a fresh installation, follow the [Windows setup guide](../../windows-local/README.md). Keep an existing deployment's configuration and volumes.
2. Install WebView2 Runtime, Node.js, rustup, Visual Studio C++ Build Tools and the Windows SDK. Rustup reads the pinned toolchain from this directory.
3. In PowerShell, from the checkout root, run the following commands.

```powershell
Set-Location apps/bolty-native
cargo run --locked
```

The app looks for the existing Windows profile in `windows-local` at the checkout root, then `local` beside the checkout. For a different installation, set `$env:BOLTY_PROFILE` to the absolute directory containing your trusted `profile.dpapi` before launch. Use the same Windows user that created the profile. The sign-in helper passes a one-use loopback link to WebView2. If the profile is missing or sign-in fails, the shell opens the local site with its existing WebView2 session, which may show a login screen.

## Desktop and Start menu shortcuts

After building with `cargo build --locked`, run `.\install-shortcuts.ps1` from this directory. For an existing installation elsewhere, pass `-ProfileDirectory` with the trusted folder containing the Windows profile and Compose configuration. This replaces the current user's Bolty shortcuts. Keep Docker Desktop running and retain the checkout and debug build.

The shortcuts restore an open preview window or start local services and launch the preview without a console. The browser launcher stays available.

## Things to keep in mind

- The preview depends on the source checkout for the login helper. Moving the executable alone will break automatic sign-in.
- Closing the window leaves the local services running. Scheduled routines depend on the worker and any required model or computer remaining available.
- The browser and WebView2 have separate cookie stores. Some external provider sign-in flows may need the browser. The embedded view restricts top-level navigation to the local workspace and sign-in handoff.
- Keep profile files, environment files, handoff links, logs and workspace data private. Anyone using your unlocked Windows account can access the workspace.

## Checks before migration

Use a test workspace for changes that create bots, send messages or schedule work.

- Confirm the expected space, bots, chat history and existing routines match the browser.
- Check the **+** menu for New bot, Import an agent, New group chat, New section and New private space.
- Check Connect apps, bot computers, tool approvals and the routine editor. On a test bot, verify one scheduled run and disable it afterward.
- Try Back, Forward, Refresh, maximize and restore. Toggle full screen with the toolbar and F11, including while the message composer has focus. Confirm the workspace resizes and input remains usable.
- Reopen the app and check that the same account and workspace return without another Codex login.

Keep the browser client available until these checks pass and a migration is approved.
