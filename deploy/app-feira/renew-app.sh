#!/bin/sh
# Renova o certificado de app.uorconnect.space e entrega-o ao Traefik.
set -eu
umask 077
base=/srv/projects/uor-connect
d=/etc/dokploy/traefik/dynamic
n=app.uorconnect.space
image=$(cat "$base/config/certbot-image")
case "$image" in *@sha256:*) ;; *) exit 1;; esac
if [ -d "$base/config/certbot/live/$n" ]; then set -- renew --cert-name "$n"; else set -- certonly --webroot -w /var/www/acme -d "$n" --cert-name "$n" --key-type ecdsa; fi
docker run --rm --security-opt no-new-privileges --cap-drop ALL --pids-limit 128 --memory 256m -v "$base/config/certbot:/etc/letsencrypt" -v "$base/data/acme-webroot:/var/www/acme" "$image" "$@" --non-interactive
live=$base/config/certbot/live/$n
openssl x509 -in "$live/fullchain.pem" -noout -checkhost "$n" | grep -q 'does match'
serial=$(openssl x509 -in "$live/fullchain.pem" -noout -serial | cut -d= -f2)
case "$serial" in ''|*[!0123456789ABCDEFabcdef]*) exit 1;; esac
t=$d/tls-uor-connect-app/$serial
grep -qF "$t/fullchain.pem" "$d/uor-connect-app.yml" && exit 0
install -d -m 0700 "$d/tls-uor-connect-app" "$t"
install -m 0600 "$live/privkey.pem" "$t/privkey.pem"
install -m 0644 "$live/fullchain.pem" "$t/fullchain.pem"
tmp=$(mktemp "$d/.uor-app.XXXXXX")
trap 'rm -f -- "$tmp"' EXIT
sed "s#@T@#$t#" "$base/config/app.traefik.tpl" > "$tmp"
chmod 0640 "$tmp"
mv -- "$tmp" "$d/uor-connect-app.yml"
