# Security

This app is meant to run privately (see [docs/private-access.md](docs/private-access.md)), for one owner. If you find a way to bypass sign-in or the agent token, read files outside the data folder, or reach the app's data without credentials, please report it privately through GitHub's **Report a vulnerability** (Security tab) rather than in a public issue. Include steps to reproduce. We'll reply within a week.

Good practice when running it:

- Keep it off the public internet; put Tailscale, a VPN or an access layer in front.
- Set `SETUP_CODE` if anyone else could reach it before you choose a password.
- Revoke the agent token in Settings when an agent no longer needs it.
- Keep keys in `.env` with tight file permissions, and back up `./data`.
