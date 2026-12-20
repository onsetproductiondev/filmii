CREATE TABLE `messages` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`source` text NOT NULL,
	`status` text DEFAULT 'new' NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`phone` text,
	`project_type` text,
	`gear` text,
	`dates` text,
	`details` text,
	`contact_method` text NOT NULL,
	`admin_notes` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	CONSTRAINT "messages_source_ck" CHECK("messages"."source" IN ('project', 'equipment')),
	CONSTRAINT "messages_status_ck" CHECK("messages"."status" IN ('new', 'replied', 'closed')),
	CONSTRAINT "messages_method_ck" CHECK("messages"."contact_method" IN ('call', 'whatsapp'))
);
--> statement-breakpoint
CREATE INDEX `messages_created_idx` ON `messages` (`created_at`);--> statement-breakpoint
CREATE INDEX `messages_status_idx` ON `messages` (`status`);