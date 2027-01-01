# Deployment

Everything runs on one Linux server with Docker. 2 vCPU and 4 GB of memory are enough to build it
there and for about 20 full rooms at once. No graphics card is needed: browsers draw the game.

| Service | What it does |
| --- | --- |
| caddy | HTTPS, the files of the page, and the way to the other services |
| web | Renders the page |
| api | `https://<domain>/api` |
| game-server | `https://<domain>/game`, also over WebSocket |
| postgres | Players and rooms. Not reachable from outside |

## First time

1. Point an A record of the domain to the server. Ports 80 and 443 have to be open. If there is an
   AAAA record, it has to point to the same server.
2. Get the code onto the server, and there:

```sh
sh deploy/setup.sh play.example.com
docker compose -f deploy/compose.yml up -d --build
```

Caddy gets the certificate by itself and renews it. `deploy/.env` holds the domain and the secrets.
It is not in git, so keep a copy.

To try everything before the domain points there, add `CADDY_OPTIONS=local_certs` to `deploy/.env`.
Browsers warn about that certificate. Remove the line and run `up -d` again for a real one.

## Login with Google and Discord

Nobody plays without it, but everything also runs without its keys, and everybody is a guest then. [DEVELOPMENT.md](DEVELOPMENT.md#login) tells how to get the keys. Write them into `deploy/.env` behind the names that
`setup.sh` has left empty there, and run `up -d` again.

A `deploy/.env` from before the login does not have these lines. Do not run `setup.sh` again: it makes new secrets, and the database
keeps its old password. On the server, add what is missing:

```sh
grep -q '^BETTER_AUTH_SECRET=.' deploy/.env || printf '\nBETTER_AUTH_SECRET=%s\n' "$(od -An -N32 -tx1 /dev/urandom | tr -d ' \n')" >> deploy/.env
nano deploy/.env      # GOOGLE_CLIENT_ID=, GOOGLE_CLIENT_SECRET=, DISCORD_CLIENT_ID= and DISCORD_CLIENT_SECRET=, each on its own line
docker compose -f deploy/compose.yml up -d --build
docker compose -f deploy/compose.yml logs api | grep login
```

The last line has to say `login: google, discord, and nobody plays without it`.

- If something is missing, everything starts all the same. A company without both of its keys has no button. Without
  `BETTER_AUTH_SECRET` nobody can log in, and the log of the api says so.
- `BETTER_AUTH_SECRET` has to stay the same. Another one logs everybody out. They find their player again when they log in.
- `LOGIN_REQUIRED=false` in `deploy/.env` lets everybody play as a guest as well, from the next `up -d` on. That helps if Google or
  Discord are down. The log says `login: google, discord` then, without the rest.
- Caddy hands `/api/auth/` on with its whole path, because the companies send people back there.

## Opening at a certain time

`OPENS_AT=2027-01-05T18:00:00+07:00` in `deploy/.env` sends every page to a countdown at `/soon` until then, from the next `up -d web` on.
Behind it runs the teaser, `apps/web/src/soon/teaser.mp4`, over and over. The game opens by itself. Empty or without the line, it is open. The api and the game server do not know about it, so a page that
was open before goes on working until somebody loads it again.

## Afterwards

```sh
docker compose -f deploy/compose.yml up -d --build          # after changes. Ends running matches
docker compose -f deploy/compose.yml ps
docker compose -f deploy/compose.yml logs -f caddy game-server
docker compose -f deploy/compose.yml exec -T postgres pg_dump -U nightshift nightshift > backup.sql
```

Make the backup before every change that brings a migration. Migrations only add something, so the version before can run with the
newer database. If you go back to one from before the login, whoever has logged in is a new guest there until the newer one is back.

Caddy answers 404 for everything under `/game/internal/` and `/api/internal/`: what the api and the game server ask each
other stays between them, and needs their secret as well.

The game server keeps its rooms in memory, also which of them are open for strangers, and has to stay one process. So does
the api, which counts in memory how often somebody presses "เล่นเลย". More processors do not make
room for more matches, faster ones do.
