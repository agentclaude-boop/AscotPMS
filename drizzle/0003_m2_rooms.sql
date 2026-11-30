CREATE TABLE `room_blocks` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`created_by` text,
	`updated_by` text,
	`room_id` text NOT NULL,
	`from` text NOT NULL,
	`to` text NOT NULL,
	`type` text NOT NULL,
	`reason` text NOT NULL,
	`released_at` text,
	FOREIGN KEY (`room_id`) REFERENCES `rooms`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `room_blocks_room_idx` ON `room_blocks` (`room_id`,`from`);--> statement-breakpoint
CREATE TABLE `room_nights` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`created_by` text,
	`updated_by` text,
	`room_id` text,
	`date` text NOT NULL,
	`stay_id` text,
	`block_id` text,
	FOREIGN KEY (`room_id`) REFERENCES `rooms`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`block_id`) REFERENCES `room_blocks`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "room_nights_one_owner" CHECK(("room_nights"."stay_id" IS NULL) <> ("room_nights"."block_id" IS NULL)),
	CONSTRAINT "room_nights_block_has_room" CHECK("room_nights"."block_id" IS NULL OR "room_nights"."room_id" IS NOT NULL)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `room_nights_room_date_uq` ON `room_nights` (`room_id`,`date`);--> statement-breakpoint
CREATE INDEX `room_nights_date_idx` ON `room_nights` (`date`);--> statement-breakpoint
CREATE INDEX `room_nights_stay_idx` ON `room_nights` (`stay_id`);--> statement-breakpoint
ALTER TABLE `room_categories` ADD `active` integer DEFAULT true NOT NULL;