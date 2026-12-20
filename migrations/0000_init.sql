CREATE TABLE `booking_items` (
	`booking_id` integer NOT NULL,
	`gear_id` text NOT NULL,
	`quantity` integer DEFAULT 1 NOT NULL,
	`price_per_day` integer NOT NULL,
	PRIMARY KEY(`booking_id`, `gear_id`),
	FOREIGN KEY (`booking_id`) REFERENCES `bookings`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`gear_id`) REFERENCES `gear`(`id`) ON UPDATE cascade ON DELETE restrict,
	CONSTRAINT "booking_items_quantity_ck" CHECK("booking_items"."quantity" BETWEEN 1 AND 99),
	CONSTRAINT "booking_items_price_ck" CHECK("booking_items"."price_per_day" >= 0)
);
--> statement-breakpoint
CREATE INDEX `booking_items_gear_idx` ON `booking_items` (`gear_id`);--> statement-breakpoint
CREATE TABLE `bookings` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`source` text DEFAULT 'website' NOT NULL,
	`start_date` text NOT NULL,
	`end_date` text NOT NULL,
	`customer_name` text NOT NULL,
	`customer_phone` text,
	`customer_email` text,
	`customer_city` text,
	`quoted_total` integer DEFAULT 0 NOT NULL,
	`admin_notes` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	CONSTRAINT "bookings_status_ck" CHECK("bookings"."status" IN ('pending', 'confirmed', 'cancelled', 'completed')),
	CONSTRAINT "bookings_source_ck" CHECK("bookings"."source" IN ('website', 'manual')),
	CONSTRAINT "bookings_dates_ck" CHECK("bookings"."end_date" >= "bookings"."start_date"),
	CONSTRAINT "bookings_total_ck" CHECK("bookings"."quoted_total" >= 0)
);
--> statement-breakpoint
CREATE INDEX `bookings_status_dates_idx` ON `bookings` (`status`,`start_date`,`end_date`);--> statement-breakpoint
CREATE TABLE `gear` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`family` text NOT NULL,
	`category` text NOT NULL,
	`short_spec` text NOT NULL,
	`description` text NOT NULL,
	`image` text NOT NULL,
	`price_per_day` integer DEFAULT 0 NOT NULL,
	`quantity` integer DEFAULT 1 NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`visible` integer DEFAULT true NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	CONSTRAINT "gear_category_ck" CHECK("gear"."category" IN ('cameras', 'lenses', 'lighting', 'tripods', 'grip')),
	CONSTRAINT "gear_price_ck" CHECK("gear"."price_per_day" >= 0),
	CONSTRAINT "gear_quantity_ck" CHECK("gear"."quantity" BETWEEN 1 AND 99)
);
--> statement-breakpoint
CREATE INDEX `gear_category_order_idx` ON `gear` (`category`,`sort_order`);--> statement-breakpoint
CREATE TABLE `media` (
	`key` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`content_type` text NOT NULL,
	`bytes` integer NOT NULL,
	`original_name` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	CONSTRAINT "media_kind_ck" CHECK("media"."kind" IN ('image', 'video')),
	CONSTRAINT "media_bytes_ck" CHECK("media"."bytes" >= 0)
);
--> statement-breakpoint
CREATE TABLE `settings` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `work_categories` (
	`slug` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`tagline` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `work_items` (
	`id` text PRIMARY KEY NOT NULL,
	`category_slug` text NOT NULL,
	`title` text NOT NULL,
	`subtitle` text NOT NULL,
	`video_src` text,
	`poster_src` text,
	`client` text,
	`headline` text,
	`year` text,
	`description` text,
	`stats` text,
	`role` text,
	`channels` text,
	`accent` text,
	`link` text,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`visible` integer DEFAULT true NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`category_slug`) REFERENCES `work_categories`(`slug`) ON UPDATE cascade ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `work_items_category_order_idx` ON `work_items` (`category_slug`,`sort_order`);