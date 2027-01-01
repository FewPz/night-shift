#!/bin/sh
# Writes deploy/.env with the domain and new secrets: sh deploy/setup.sh play.example.com
set -eu
domain=${1:?"usage: sh deploy/setup.sh <domain>"}
file="$(dirname "$0")/.env"
if [ -e "$file" ]; then
  echo "$file is already there. Change DOMAIN in it to use another one." >&2
  exit 1
fi
umask 077
secret() { od -An -N32 -tx1 /dev/urandom | tr -d ' \n'; }
cat > "$file" <<END
DOMAIN=$domain
POSTGRES_PASSWORD=$(secret)
JOIN_TOKEN_SECRET=$(secret)
SERVER_TO_SERVER_SECRET=$(secret)
BETTER_AUTH_SECRET=$(secret)
# For the login. Without these everybody is a guest. docs/DEPLOYMENT.md tells where these come from.
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
DISCORD_CLIENT_ID=
DISCORD_CLIENT_SECRET=
# Who can log in has to. "false" lets everybody play as a guest as well.
LOGIN_REQUIRED=
END
echo "wrote $file"
