-- Bookings calendar + hourly rentals. Only adds a table and columns; existing data is kept.
CREATE TABLE `reservations` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`gear_id` text NOT NULL,
	`quantity` integer DEFAULT 1 NOT NULL,
	`start_at` text NOT NULL,
	`end_at` text NOT NULL,
	`kind` text DEFAULT 'rental' NOT NULL,
	`customer_name` text,
	`customer_phone` text,
	`note` text,
	`enquiry_id` integer,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`gear_id`) REFERENCES `gear`(`id`) ON UPDATE cascade ON DELETE restrict,
	FOREIGN KEY (`enquiry_id`) REFERENCES `enquiries`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "reservations_quantity_ck" CHECK("reservations"."quantity" BETWEEN 1 AND 99),
	CONSTRAINT "reservations_time_ck" CHECK("reservations"."end_at" > "reservations"."start_at"),
	CONSTRAINT "reservations_kind_ck" CHECK("reservations"."kind" IN ('rental', 'maintenance', 'blocked'))
);
--> statement-breakpoint
CREATE INDEX `reservations_gear_time_idx` ON `reservations` (`gear_id`,`start_at`,`end_at`);--> statement-breakpoint
CREATE INDEX `reservations_time_idx` ON `reservations` (`start_at`,`end_at`);--> statement-breakpoint
CREATE INDEX `reservations_enquiry_idx` ON `reservations` (`enquiry_id`);--> statement-breakpoint
ALTER TABLE `enquiries` ADD `start_at` text;--> statement-breakpoint
ALTER TABLE `enquiry_items` ADD `unit` text DEFAULT 'day' NOT NULL CHECK(`unit` IN ('day', 'hour'));--> statement-breakpoint
ALTER TABLE `gear` ADD `price_per_hour` integer DEFAULT 0 NOT NULL CHECK(`price_per_hour` >= 0);--> statement-breakpoint
ALTER TABLE `gear` ADD `min_hours` integer DEFAULT 2 NOT NULL CHECK(`min_hours` BETWEEN 1 AND 24);