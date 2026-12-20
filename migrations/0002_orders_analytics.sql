CREATE TABLE `daily_stats` (
	`day` text NOT NULL,
	`metric` text NOT NULL,
	`gear_id` text DEFAULT '' NOT NULL,
	`count` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`day`, `metric`, `gear_id`),
	CONSTRAINT "daily_stats_metric_ck" CHECK("daily_stats"."metric" IN ('view', 'visitor', 'cart_add')),
	CONSTRAINT "daily_stats_count_ck" CHECK("daily_stats"."count" >= 0)
);
--> statement-breakpoint
CREATE TABLE `daily_visitors` (
	`day` text NOT NULL,
	`hash` text NOT NULL,
	PRIMARY KEY(`day`, `hash`)
);
--> statement-breakpoint
CREATE TABLE `enquiries` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`status` text DEFAULT 'new' NOT NULL,
	`customer_name` text NOT NULL,
	`customer_email` text NOT NULL,
	`customer_city` text NOT NULL,
	`customer_phone` text,
	`contact_method` text NOT NULL,
	`item_count` integer DEFAULT 0 NOT NULL,
	`quoted_total` integer DEFAULT 0 NOT NULL,
	`admin_notes` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	CONSTRAINT "enquiries_status_ck" CHECK("enquiries"."status" IN ('new', 'contacted', 'confirmed', 'completed', 'cancelled')),
	CONSTRAINT "enquiries_method_ck" CHECK("enquiries"."contact_method" IN ('call', 'whatsapp')),
	CONSTRAINT "enquiries_total_ck" CHECK("enquiries"."quoted_total" >= 0)
);
--> statement-breakpoint
CREATE INDEX `enquiries_created_idx` ON `enquiries` (`created_at`);--> statement-breakpoint
CREATE INDEX `enquiries_status_idx` ON `enquiries` (`status`);--> statement-breakpoint
CREATE TABLE `enquiry_items` (
	`enquiry_id` integer NOT NULL,
	`gear_id` text NOT NULL,
	`gear_name` text NOT NULL,
	`category` text NOT NULL,
	`quantity` integer NOT NULL,
	`days` integer NOT NULL,
	`price_per_day` integer NOT NULL,
	PRIMARY KEY(`enquiry_id`, `gear_id`),
	FOREIGN KEY (`enquiry_id`) REFERENCES `enquiries`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "enquiry_items_quantity_ck" CHECK("enquiry_items"."quantity" BETWEEN 1 AND 99),
	CONSTRAINT "enquiry_items_days_ck" CHECK("enquiry_items"."days" BETWEEN 1 AND 365),
	CONSTRAINT "enquiry_items_price_ck" CHECK("enquiry_items"."price_per_day" >= 0)
);
--> statement-breakpoint
CREATE INDEX `enquiry_items_gear_idx` ON `enquiry_items` (`gear_id`);--> statement-breakpoint
CREATE TABLE `rate_limits` (
	`key` text PRIMARY KEY NOT NULL,
	`count` integer DEFAULT 0 NOT NULL,
	`window_start` integer NOT NULL
);
