# Private access

The machine is for one person. It holds your drafts, your edits and your API keys, so only you should be able to reach it. It has its own password, but don't rely on that alone: keep it off the public internet and reach it through something private.

By default `docker compose up` publishes the app on `127.0.0.1:3000`, which is only reachable from the server itself. Every option below builds on that.

| Option | Best for | HTTPS (needed for push) | Phone |
| --- | --- | --- | --- |
| Tailscale | Most people | Yes, automatic | Yes |
| SSH tunnel | A laptop, no extra software | Counts as secure on `localhost` | Awkward |
| Cloudflare Tunnel + Access | You already use Cloudflare | Yes | Yes |
| WireGuard / your own VPN | You already run one | Only if you add a certificate | Yes |

Whichever you use, set `APP_URL` in `.env` to the address you open, so links in notifications and agent replies point to the right place.

## Tailscale (recommended)

[Tailscale](https://tailscale.com) puts your server, laptop and phone on a private network. Nothing is opened to the internet, and you get a real HTTPS address.

1. Install Tailscale on your phone and computer and sign in.
2. In the Tailscale admin, turn on **MagicDNS** and **HTTPS certificates** (DNS page).

Then pick one:

**A. Tailscale on the server itself.** Install Tailscale on the server, then:

```bash
docker compose up -d
sudo tailscale serve --bg 3000
```

Open the `https://<server>.<tailnet>.ts.net` address it prints.

**B. Tailscale as a sidecar container** (nothing installed on the host). Create an auth key in the admin (Settings → Keys), then:

```bash
TS_AUTHKEY=tskey-auth-xxxxx docker compose -f docker-compose.yml -f docker-compose.tailscale.yml up -d
```

The app joins your tailnet as `content` and is served at `https://content.<tailnet>.ts.net`. It isn't published on the host at all.

To lock it down further, use Tailscale ACLs so only your own devices can reach it, and turn on Tailnet Lock.

## SSH tunnel

If you can SSH into the server, you already have a private path:

```bash
ssh -N -L 3000:localhost:3000 you@your-server
```

Leave it running and open <http://localhost:3000> on your computer. Browsers treat `localhost` as secure, so push notifications work on that computer. On a phone this needs an SSH app with port forwarding, so Tailscale is easier there.

## Cloudflare Tunnel with Access

If your domain is on Cloudflare:

1. Run `cloudflared` on the server with a tunnel to `http://localhost:3000`.
2. In Cloudflare Zero Trust, add an **Access application** for that hostname with a policy that allows only your email (one-time code or your identity provider).

Never publish the tunnel without the Access policy in front of it. An agent outside your network then needs an Access service token to get through; running the agent inside your network is simpler.

## WireGuard or another VPN

Bind the port to the VPN interface instead of localhost, for example `"10.0.0.1:3000:3000"` in `docker-compose.yml`. Push notifications need HTTPS, so put a reverse proxy with a certificate (Caddy, Traefik) in front if you want them.

## Don't

- Don't change the port to `0.0.0.0:3000` or forward port 3000 on your router.
- Don't put the app behind a public reverse proxy without an access layer (Tailscale, Cloudflare Access, a VPN).
- If someone else could reach the app before you finish setup, set `SETUP_CODE` in `.env`: the first password then needs that code.

## Push notifications on your phone

Push needs HTTPS (or `localhost`).

- **iPhone and iPad** (iOS 16.4 or later): open the app in Safari, tap Share → **Add to Home Screen**, open it from the Home Screen, then turn on **Settings → Notifications → On this device**. Push doesn't work in a normal Safari tab.
- **Android**: in Chrome, turn it on in Settings. Installing it to the home screen is optional.
- **Desktop**: turn it on in Settings in any modern browser.

Turn it on once per device. A test notification arrives right away.

## Agents and private access

Agents reach the machine the same way you do. An agent on your laptop works if the laptop is on your tailnet (or has the SSH tunnel open). Cloud-hosted agents (for example ChatGPT connectors) can't reach a private address, which is the point; run your agent on a machine inside your private network instead.

## Keep it running on your computer

On your own computer the app only works while it runs. The easy ways:

- **Docker Desktop:** turn on "Start Docker Desktop when you sign in". The compose file restarts the app with Docker.
- **Without Docker, on a Mac:** save this as `~/Library/LaunchAgents/com.content-machine.plist` (change both paths to your folder and to `which node`), then run `launchctl load ~/Library/LaunchAgents/com.content-machine.plist`.

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>com.content-machine</string>
  <key>WorkingDirectory</key><string>/Users/you/agentic-content-machine</string>
  <key>ProgramArguments</key>
  <array><string>/opt/homebrew/bin/node</string><string>scripts/start.mjs</string></array>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
</dict>
</plist>
```

- **Without Docker, on Linux:** a systemd user service that runs `node scripts/start.mjs` in the folder works the same way.

When the computer wakes, Feed and Growth catch up by themselves. A check-in more than two hours late is skipped, so you don't get a burst of old ones.
