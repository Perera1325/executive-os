# Deployment
**Status: not deployed.** No live URL exists yet. Deploying requires accounts/credentials only you can provide.

## Docker (any host)
```bash
cp .env.example .env     # set EOS_SECRET_KEY, EOS_COOKIE_SECURE=true, EOS_CORS_ORIGINS, DB password
docker compose up --build -d
```
Put it behind HTTPS (Caddy/nginx/cloud LB). The web container is the only public entry; the API stays internal.

## Managed (render.yaml provided)
1. Render → New → Blueprint → select this repo (creates Postgres, API, web).
2. Set `EOS_SECRET_KEY` (`openssl rand -hex 32`) and `EOS_CORS_ORIGINS` to the web URL; `EOS_COOKIE_SECURE=true`.
3. Create the first owner at `/login` (sign-up), then set `EOS_ALLOW_REGISTRATION=false`.
4. Verify `/readyz` and log in before announcing the URL.

Run migrations: `alembic upgrade head` (the API image does this on start).

## Free tier notes (Render)
Free web services sleep after ~15 min idle (first request takes ~1 min). The free Postgres database expires after 30 days. Free services have no persistent disk, so uploaded documents are lost on restart; use paid disk or object storage for real use.
