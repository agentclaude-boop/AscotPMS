CREATE TABLE `reservations` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`created_by` text,
	`updated_by` text,
	`number` integer NOT NULL,
	`kind` text NOT NULL,
	`status` text NOT NULL,
	`guest_id` text NOT NULL,
	`company_id` text,
	`source` text NOT NULL,
	`external_ref` text DEFAULT '' NOT NULL,
	`option_expires` text,
	`arrival` text NOT NULL,
	`departure` text NOT NULL,
	`adults` integer NOT NULL,
	`children` integer NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`special_requests` text DEFAULT '' NOT NULL,
	`deposit_cents` integer DEFAULT 0 NOT NULL,
	`deposit_due` text,
	`pricelist_id` text,
	`cancellation_snapshot` text NOT NULL,
	`cancel_reason` text DEFAULT '' NOT NULL,
	`cancelled_at` text,
	`cancellation_fee_cents` integer,
	`noshow_fee_cents` integer,
	`created_from_offer_id` text,
	`legacy_id` text,
	FOREIGN KEY (`guest_id`) REFERENCES `guests`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`pricelist_id`) REFERENCES `pricelists`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `reservations_number_uq` ON `reservations` (`number`);--> statement-breakpoint
CREATE INDEX `reservations_status_idx` ON `reservations` (`status`);--> statement-breakpoint
CREATE INDEX `reservations_arrival_idx` ON `reservations` (`arrival`);--> statement-breakpoint
CREATE INDEX `reservations_guest_idx` ON `reservations` (`guest_id`);--> statement-breakpoint
CREATE INDEX `reservations_external_ref_idx` ON `reservations` (`external_ref`);--> statement-breakpoint
CREATE TABLE `stay_night_prices` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`created_by` text,
	`updated_by` text,
	`stay_id` text NOT NULL,
	`date` text NOT NULL,
	`price_cents` integer,
	`source` text NOT NULL,
	`pricelist_id` text,
	`note` text DEFAULT '' NOT NULL,
	FOREIGN KEY (`stay_id`) REFERENCES `stays`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`pricelist_id`) REFERENCES `pricelists`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `stay_night_prices_stay_date_uq` ON `stay_night_prices` (`stay_id`,`date`);--> statement-breakpoint
CREATE TABLE `stays` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`created_by` text,
	`updated_by` text,
	`reservation_id` text NOT NULL,
	`room_id` text,
	`category_id` text NOT NULL,
	`arrival` text NOT NULL,
	`departure` text NOT NULL,
	`adults` integer NOT NULL,
	`children` integer NOT NULL,
	`guest_ids` text NOT NULL,
	`status` text NOT NULL,
	`breakfast_count` integer NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	FOREIGN KEY (`reservation_id`) REFERENCES `reservations`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`room_id`) REFERENCES `rooms`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`category_id`) REFERENCES `room_categories`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `stays_reservation_idx` ON `stays` (`reservation_id`);--> statement-breakpoint
CREATE INDEX `stays_arrival_idx` ON `stays` (`arrival`);--> statement-breakpoint
CREATE INDEX `stays_departure_idx` ON `stays` (`departure`);--> statement-breakpoint
CREATE INDEX `stays_room_idx` ON `stays` (`room_id`);