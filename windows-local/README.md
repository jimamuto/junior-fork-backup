# Windows launcher for Rakazo

This fork adds a local Codex connector and automatic sign-in for one Windows user. It uses the published Rakazo images. Changes to the app source require a separate source build as described in the [project README](../README.md).

Use a private Windows PC with Docker Desktop running Linux containers, Git for Windows, Node 24 and the npm installation of Codex CLI. Check that `codex login status` reports a ChatGPT login. Requests count against that account's limits.

1. In this directory, open Git Bash and run `bash ../infra/compose/install-images.sh --prepare-only` to generate a fresh configuration.
2. Double-click **Start Rakazo.cmd**. The launcher configures a fresh installation, starts Docker Compose and opens the local app on port 18573. Allow time for the initial image downloads.
3. Run `node test.mjs` for an optional live tool-call test. It sends a sample prompt to Codex.

Use this on a fresh deployment only. If you already run Rakazo, keep using its original launcher and configuration. A second installation with different secrets must not share its database or volumes.

The first launch creates a local owner account and protects its random password with Windows DPAPI. Launching again opens a one-use redirect to set session cookies. Anyone using your unlocked Windows profile can open the account. Keep the app on loopback. Keep the generated environment file and profile.dpapi private and back up the encryption key securely.

The connector listens on loopback port 18473, requires a generated bearer key and runs Codex in ephemeral read-only mode. It sends conversation text and available tools to Codex and returns the completed response as a single chunk. It does not provide live token streaming or image input. Closing the browser leaves Docker and the connector running.
