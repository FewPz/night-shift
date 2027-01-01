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

## Afterwards

```sh
docker compose -f deploy/compose.yml up -d --build          # after changes. Ends running matches
docker compose -f deploy/compose.yml ps
docker compose -f deploy/compose.yml logs -f caddy game-server
docker compose -f deploy/compose.yml exec -T postgres pg_dump -U nightshift nightshift > backup.sql
```

Caddy answers 404 for everything under `/game/internal/` and `/api/internal/`: what the api and the game server ask each
other stays between them, and needs their secret as well.

The game server keeps its rooms in memory, also which of them are open for strangers, and has to stay one process. So does
the api, which counts in memory how often somebody presses "เล่นเลย". More processors do not make
room for more matches, faster ones do.
