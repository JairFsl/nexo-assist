CREATE TABLE `client_hits` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`client` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `client_hits_client_idx` ON `client_hits` (`client`,`created_at`);--> statement-breakpoint
ALTER TABLE `agent_turns` ADD `cached_input_tokens` integer DEFAULT 0 NOT NULL;