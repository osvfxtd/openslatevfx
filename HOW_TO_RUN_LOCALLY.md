# Running Openslate VFX Studio Locally

One script does everything — installs dependencies, sets up the database,
pushes the schema, seeds content, and starts both servers.

---

## Requirements (one-time setup)

| Tool | Min version | Download |
|------|-------------|----------|
| **Node.js** | v18 LTS | https://nodejs.org |
| **pnpm** | any | auto-installed by the script |

> `pnpm` is installed automatically if it is not already on your machine.

---

## Quick start

### Mac / Linux

```bash
chmod +x start.sh
./start.sh
```

### Windows

Double-click **`start.bat`**

That's it — the script handles everything else.

---

## What it does automatically

1. Verifies Node.js v18+
2. Installs `pnpm` if missing
3. **Detects online / offline:**
   - **Online** → uses the Supabase cloud database already in `.env`
   - **Offline** → installs local PostgreSQL, creates the `openslate_vfx` database, writes the local `DATABASE_URL` to `.env`
4. Generates a `JWT_SECRET` if one is not set
5. Runs `pnpm install`
6. Pushes the Drizzle schema (`CREATE TABLE` if tables are missing)
7. Starts the API server on **port 8080**
8. Waits for the API to be ready, then starts the web app on **port 5173**
9. Seeds default content (projects, services, team members) on first boot

---

## What opens

| Service | URL |
|---------|-----|
| Website | http://localhost:5173 |
| API health check | http://localhost:8080/api/health |
| Admin panel | http://localhost:5173/osadmin |
| Admin password | shown in the terminal / in `.env` as `ADMIN_PASSWORD` |

---

## Stopping the servers

| Platform | How |
|----------|-----|
| Mac / Linux | Press `Ctrl+C` in the terminal |
| Windows | Close the two server windows that opened |

---

## Forcing a specific mode

```bash
./start.sh --local    # always use local PostgreSQL (offline)
./start.sh --online   # always use the .env DATABASE_URL (online)
```

---

## Offline mode — how PostgreSQL is set up

The script auto-installs and starts PostgreSQL if it is not already present:

| OS | Method |
|----|--------|
| macOS | `brew install postgresql@16` (requires Homebrew) |
| Ubuntu / Debian | `sudo apt-get install postgresql` |
| Fedora / RHEL | `sudo dnf install postgresql-server` |
| Arch Linux | `sudo pacman -S postgresql` |
| Windows | Install manually from https://www.postgresql.org/download/windows/ |

The local database is named `openslate_vfx`. The script creates it and writes
the connection string to `.env` automatically. No passwords or extra config
are needed for local development.

---

## Email alerts (contact form / job applications)

Email is sent via the Gmail credentials in `.env` (`SMTP_USER` / `SMTP_PASS`).
When working offline, email delivery will simply fail silently — the API logs
a warning and continues. All form submissions are still saved to the database
and visible in the admin panel at `/osadmin`.

---

## Troubleshooting

**Port already in use**
→ Something else is running on port 5173 or 8080. Stop those processes or restart.

**"pg_isready not found" on Mac**
→ Run `brew link postgresql@16 --force` then re-run the script.

**Schema push fails**
→ The database is likely unreachable. If offline, add `--local` flag to let the
script set up a local PostgreSQL automatically.

**"DATABASE_URL must be set" error**
→ Your `.env` has the placeholder URL. Run `./start.sh --local` to auto-configure
a local database, or paste a real connection string into `.env`.
