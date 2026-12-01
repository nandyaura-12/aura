# Aura deploy — Hostinger frontend + VPS backend

Split hosting:

| Piece | Where |
| --- | --- |
| React frontend (`frontend/dist`) | Hostinger shared hosting (`public_html`) |
| Node API (`backend`) | Hostinger VPS (**Docker Manager** or PM2 + Nginx) |
| MongoDB | MongoDB Atlas (recommended) |
| Images | Cloudinary |

Replace `YOUR_DOMAIN` everywhere with your real domain (example: `aurajewellery.com`).

## Auto-deploy (GitHub Actions)

Push to `main` (or Actions → **Deploy** → Run workflow) will:

1. Build frontend and FTP-upload `frontend/dist` to Hostinger
2. SSH into the VPS, `git pull`, and `docker compose up -d --build`

### One-time setup

**GitHub → repo → Settings → Secrets and variables → Actions** — add:

| Secret | Example |
| --- | --- |
| `FTP_SERVER` | Hostinger FTP host (hPanel → FTP Accounts) |
| `FTP_USERNAME` | FTP username |
| `FTP_PASSWORD` | FTP password |
| `FTP_SERVER_DIR` | `public_html/` (or `./` if already in site root) |
| `VPS_HOST` | `189.72.188.50` |
| `VPS_USERNAME` | `root` |
| `VPS_SSH_KEY` | Private key PEM for VPS SSH |

**VPS one-time:**

```bash
git clone https://github.com/nandyaura-12/aura.git ~/aura
nano ~/aura/backend/.env   # real MONGO_URI, CLIENT_URL, Cloudinary, etc.
cd ~/aura
docker compose up -d --build
```

If Hostinger **Docker Manager** already runs `aura-api`, stop/remove that panel app first so port `5000` is free — use this SSH compose as the single backend.

Workflow file: [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml)

## Fast path: Hostinger Docker Manager (Compose)

1. Put real `MONGO_URI`, `CLIENT_URL`, and Cloudinary values in [`docker-compose.yml`](docker-compose.yml) (or edit env in the panel after deploy).
2. Push to GitHub `main`.
3. VPS → **Docker Manager** → **Compose**
4. Application name: e.g. `nandysaura`
5. Paste URL:

```text
https://raw.githubusercontent.com/nandyaura-12/aura/main/docker-compose.yml
```

6. Click **Deploy**
7. Open port **5000** in VPS firewall if needed, or put Nginx/SSL in front of `api.YOUR_DOMAIN` → `127.0.0.1:5000`
8. Check: `http://VPS_IP:5000/api/health`

## 1. DNS

| Record | Host | Value |
| --- | --- | --- |
| A / ALIAS | `@` | Hostinger shared hosting IP / target |
| CNAME or A | `www` | Hostinger / apex |
| A | `api` | **VPS public IP** |

## 2. Backend on Hostinger VPS

### Install runtime

```bash
# Ubuntu example
sudo apt update
sudo apt install -y nginx
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs
sudo npm install -g pm2
```

### App + env

```bash
git clone https://github.com/nandyaura-12/aura.git
cd aura/backend
npm install --omit=dev
cp .env.example .env
nano .env
```

Production `.env` values:

```env
PORT=5000
MONGO_URI=mongodb+srv://USER:PASS@cluster.mongodb.net/aura_admin
CLIENT_URL=https://YOUR_DOMAIN,https://www.YOUR_DOMAIN
CLOUDINARY_CLOUD_NAME=...
CLOUDINARY_API_KEY=...
CLOUDINARY_API_SECRET=...
```

### Start with PM2

From the repo root:

```bash
pm2 start deploy/ecosystem.config.cjs
pm2 save
pm2 startup
```

Or from `backend/`:

```bash
pm2 start server.js --name aura-api
pm2 save
```

Health check locally on the VPS:

```bash
curl http://127.0.0.1:5000/api/health
```

### Nginx reverse proxy + SSL

1. Copy [`deploy/nginx-api.conf`](deploy/nginx-api.conf) to `/etc/nginx/sites-available/aura-api`
2. Replace `api.YOUR_DOMAIN` with your API host
3. Enable and reload:

```bash
sudo ln -s /etc/nginx/sites-available/aura-api /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
sudo certbot --nginx -d api.YOUR_DOMAIN
```

Public check:

```bash
curl https://api.YOUR_DOMAIN/api/health
```

## 3. Frontend on Hostinger shared hosting

### Build

On your PC (or CI):

1. Edit [`frontend/.env.production`](frontend/.env.production):

```env
VITE_API_URL=https://api.YOUR_DOMAIN/api
```

2. Build:

```bash
cd frontend
npm install
npm run build
```

3. Upload **everything inside** `frontend/dist/` to Hostinger File Manager → `public_html`  
   (includes `.htaccess` for React Router SPA fallback)

### Hostinger checklist

- SSL enabled for `YOUR_DOMAIN` / `www`
- Site points at `public_html` with `index.html` at the root
- Open `https://YOUR_DOMAIN` and confirm admin/store pages load
- Confirm network calls go to `https://api.YOUR_DOMAIN/api/...`

## 4. CORS note

Backend reads `CLIENT_URL` (comma-separated). Include every browser origin that hosts the frontend, e.g.:

```env
CLIENT_URL=https://YOUR_DOMAIN,https://www.YOUR_DOMAIN
```

## 5. Local development (unchanged)

- Frontend: `npm run dev` in `frontend` (Vite still proxies `/api` → `localhost:5000`)
- Backend: `npm run dev` in `backend`
- Keep local `.env` with `CLIENT_URL=http://localhost:5173`

## Quick verify

1. `https://api.YOUR_DOMAIN/api/health` → `{ "status": "ok", ... }`
2. `https://YOUR_DOMAIN` loads
3. Admin pages that call the API work without CORS errors in the browser console
