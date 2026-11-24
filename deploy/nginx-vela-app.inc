# VELA web app + API (shared by the 8090 and https server blocks).
# Lives in /www/server/panel/vhost/nginx/vela/app.inc on the server.
root /www/wwwroot/vela;
index index.html;

# Video uploads go up to 100 MB on the backend.
client_max_body_size 101m;

# API: the VELA backend (systemd service "vela").
location /api/ {
    proxy_pass http://127.0.0.1:8088;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    # AI analysis can take a while.
    proxy_read_timeout 180s;
    proxy_send_timeout 180s;
    proxy_request_buffering off;
}

# Built files have content hashes in their names: cache them for a long time.
location /assets/ {
    expires 30d;
    add_header Cache-Control "public, immutable";
    try_files $uri =404;
}

# The app itself: always fetch a fresh index.html so new deploys show up straight away.
location = /index.html {
    add_header Cache-Control "no-cache";
}

# Page links (/app/..., /login) are handled by the app.
location / {
    try_files $uri $uri/ /index.html;
}

location ~ /\. { deny all; }

access_log /www/wwwlogs/vela.log;
error_log /www/wwwlogs/vela.error.log;
