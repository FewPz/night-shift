ALTER TABLE "match_players" ADD COLUMN "part1" integer;--> statement-breakpoint
ALTER TABLE "match_players" ADD COLUMN "part2" integer;--> statement-breakpoint
ALTER TABLE "match_players" ADD COLUMN "part3" integer;--> statement-breakpoint
ALTER TABLE "match_players" ADD COLUMN "part4" integer;--> statement-breakpoint
ALTER TABLE "match_players" ADD COLUMN "kills" integer;--> statement-breakpoint
-- Until now a kill was worth 300, and nothing else told how many there were.
UPDATE "match_players" SET "kills" = "score" / 300 WHERE "role" = 'ghost';
