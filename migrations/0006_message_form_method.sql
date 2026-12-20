-- Lets messages record "form" (main button) as well as call / WhatsApp.
-- Rebuilds only the messages table; every existing message is copied over.
CREATE TABLE `__new_messages` (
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
	CONSTRAINT "messages_source_ck" CHECK("__new_messages"."source" IN ('project', 'equipment')),
	CONSTRAINT "messages_status_ck" CHECK("__new_messages"."status" IN ('new', 'replied', 'closed')),
	CONSTRAINT "messages_method_ck" CHECK("__new_messages"."contact_method" IN ('form', 'call', 'whatsapp'))
);
--> statement-breakpoint
INSERT INTO `__new_messages`("id", "source", "status", "name", "email", "phone", "project_type", "gear", "dates", "details", "contact_method", "admin_notes", "created_at", "updated_at") SELECT "id", "source", "status", "name", "email", "phone", "project_type", "gear", "dates", "details", "contact_method", "admin_notes", "created_at", "updated_at" FROM `messages`;--> statement-breakpoint
DROP TABLE `messages`;--> statement-breakpoint
ALTER TABLE `__new_messages` RENAME TO `messages`;--> statement-breakpoint
CREATE INDEX `messages_created_idx` ON `messages` (`created_at`);--> statement-breakpoint
CREATE INDEX `messages_status_idx` ON `messages` (`status`);