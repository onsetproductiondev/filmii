CREATE TABLE `login_attempts` (
	`key` text PRIMARY KEY NOT NULL,
	`failures` integer DEFAULT 0 NOT NULL,
	`window_start` integer NOT NULL,
	CONSTRAINT "login_attempts_failures_ck" CHECK("login_attempts"."failures" >= 0)
);
