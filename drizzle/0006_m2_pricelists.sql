CREATE TABLE `pricelist_periods` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`created_by` text,
	`updated_by` text,
	`pricelist_id` text NOT NULL,
	`from` text NOT NULL,
	`to` text NOT NULL,
	`weekdays` integer NOT NULL,
	`category_id` text NOT NULL,
	`price_cents` integer NOT NULL,
	`min_stay` integer,
	FOREIGN KEY (`pricelist_id`) REFERENCES `pricelists`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`category_id`) REFERENCES `room_categories`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `pricelist_periods_list_idx` ON `pricelist_periods` (`pricelist_id`,`category_id`,`from`);--> statement-breakpoint
CREATE TABLE `pricelists` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`created_by` text,
	`updated_by` text,
	`name` text NOT NULL,
	`kind` text NOT NULL,
	`company_id` text,
	`valid_from` text NOT NULL,
	`valid_to` text,
	`priority` integer NOT NULL,
	`cancellation_terms` text DEFAULT '' NOT NULL,
	`free_cancel_days` integer,
	`late_cancel_rule` text DEFAULT 'none' NOT NULL,
	`late_cancel_bp` integer,
	`noshow_rule` text DEFAULT 'none' NOT NULL,
	`noshow_bp` integer,
	`active` integer DEFAULT true NOT NULL,
	FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `pricelists_company_idx` ON `pricelists` (`company_id`);