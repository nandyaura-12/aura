# Aura deploy — Hostinger frontend + VPS backend

Split hosting:

| Piece | Where |
| --- | --- |
| React frontend (`frontend/dist`) | Hostinger shared hosting (`public_html`) |
| Node API (`backend`) | Hostinger VPS (**Docker Manager** or PM2 + Nginx) |
| MongoDB | MongoDB Atlas (recommended) |
| Images | Cloudinary |

Replace `YOUR_DOMAIN` everywhere with your real domain (example: `aurajewellery.com`).

## Fast path: Hostinger Docker Manager (Compose)

Deploys **both** frontend (`aura-web` on port 80) and backend (`aura-api`). Nginx serves the site and proxies `/api` → API.

1. Put real `MONGO_URI`, `CLIENT_URL`, and Cloudinary/Cashfree values in [`docker-compose.yml`](docker-compose.yml) (or edit env in the panel after deploy).
2. Push to GitHub `main`.
3. VPS → **Docker Manager** → **Compose** (or rebuild existing app)
4. Application name: e.g. `nandysaura`
5. Paste URL:

```text
https://raw.githubusercontent.com/nandyaura-12/aura/main/docker-compose.yml
```

6. Click **Deploy**
7. Firewall: allow TCP **80** (and 443 if using Traefik)
8. Check:
   - Site: `http://VPS_IP/`
   - API: `http://VPS_IP/api/health`
9. Optional: **Deploy Traefik** + point domain A-record to VPS for HTTPS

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
