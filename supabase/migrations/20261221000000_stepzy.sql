begin;
create schema stepzy;
revoke all on schema stepzy from public, anon, authenticated;
set local search_path = stepzy, pg_catalog;
CREATE TABLE players (
	id text PRIMARY KEY NOT NULL,
	code text NOT NULL,
	data text NOT NULL,
	rev integer DEFAULT 0 NOT NULL,
	blocked integer DEFAULT 0 NOT NULL,
	created double precision NOT NULL,
	updated double precision NOT NULL
);

CREATE UNIQUE INDEX players_code_unique ON players (code);
CREATE TABLE duels (
	id text PRIMARY KEY NOT NULL,
	challenger text NOT NULL,
	opponent text NOT NULL,
	target integer NOT NULL,
	start_a integer DEFAULT 0 NOT NULL,
	start_b integer DEFAULT 0 NOT NULL,
	status text NOT NULL,
	winner text,
	claimed integer DEFAULT 0 NOT NULL,
	created double precision NOT NULL,
	FOREIGN KEY (challenger) REFERENCES players(id) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (opponent) REFERENCES players(id) ON UPDATE no action ON DELETE no action
);

CREATE INDEX duels_challenger_idx ON duels (challenger);
CREATE INDEX duels_opponent_idx ON duels (opponent);
CREATE TABLE friendships (
	id text PRIMARY KEY NOT NULL,
	requester text NOT NULL,
	recipient text NOT NULL,
	status text NOT NULL,
	created double precision NOT NULL,
	FOREIGN KEY (requester) REFERENCES players(id) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (recipient) REFERENCES players(id) ON UPDATE no action ON DELETE no action
);

CREATE INDEX friends_requester_idx ON friendships (requester);
CREATE INDEX friends_recipient_idx ON friendships (recipient);
CREATE TABLE settings (
	id text PRIMARY KEY NOT NULL,
	data text NOT NULL
);

CREATE TABLE missions (
	id text PRIMARY KEY NOT NULL,
	player text NOT NULL,
	title text NOT NULL,
	target integer NOT NULL,
	reward integer NOT NULL,
	start integer NOT NULL,
	claimed integer DEFAULT 0 NOT NULL,
	cancelled integer DEFAULT 0 NOT NULL,
	created double precision NOT NULL,
	FOREIGN KEY (player) REFERENCES players(id) ON UPDATE no action ON DELETE no action
);

CREATE INDEX mission_player_idx ON missions (player);
CREATE TABLE step_sync_tokens (
	player text PRIMARY KEY NOT NULL,
	token_hash text NOT NULL,
	created double precision NOT NULL,
	FOREIGN KEY (player) REFERENCES players(id) ON UPDATE no action ON DELETE no action
);

CREATE UNIQUE INDEX step_sync_tokens_token_hash_unique ON step_sync_tokens (token_hash);
ALTER TABLE step_sync_tokens ADD provider text DEFAULT 'apple' NOT NULL;
create table admins(id uuid primary key references auth.users(id) on delete cascade);
commit;
