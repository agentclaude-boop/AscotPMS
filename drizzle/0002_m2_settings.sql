CREATE TABLE `number_ranges` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`created_by` text,
	`updated_by` text,
	`key` text NOT NULL,
	`format` text NOT NULL,
	`next_number` integer NOT NULL,
	`year_reset` integer DEFAULT false NOT NULL,
	`last_year` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `number_ranges_key_uq` ON `number_ranges` (`key`);--> statement-breakpoint
CREATE TABLE `tax_rates` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`created_by` text,
	`updated_by` text,
	`code` text NOT NULL,
	`percent_bp` integer NOT NULL,
	`valid_from` text NOT NULL,
	`valid_to` text,
	`label` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `tax_rates_code_idx` ON `tax_rates` (`code`,`valid_from`);