CREATE TABLE `companies` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`created_by` text,
	`updated_by` text,
	`name` text NOT NULL,
	`street` text DEFAULT '' NOT NULL,
	`zip` text DEFAULT '' NOT NULL,
	`city` text DEFAULT '' NOT NULL,
	`country` text DEFAULT 'DE' NOT NULL,
	`vat_id` text DEFAULT '' NOT NULL,
	`customer_number` text DEFAULT '' NOT NULL,
	`billing_email` text DEFAULT '' NOT NULL,
	`cost_center` text DEFAULT '' NOT NULL,
	`payment_terms` text NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`search_text` text NOT NULL,
	`legacy_id` text
);
--> statement-breakpoint
CREATE INDEX `companies_name_idx` ON `companies` (`name`);--> statement-breakpoint
CREATE TABLE `guests` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`created_by` text,
	`updated_by` text,
	`salutation` text DEFAULT '' NOT NULL,
	`first_name` text DEFAULT '' NOT NULL,
	`last_name` text NOT NULL,
	`company_id` text,
	`street` text DEFAULT '' NOT NULL,
	`zip` text DEFAULT '' NOT NULL,
	`city` text DEFAULT '' NOT NULL,
	`country` text NOT NULL,
	`nationality` text NOT NULL,
	`birth_date` text,
	`email` text DEFAULT '' NOT NULL,
	`phone` text DEFAULT '' NOT NULL,
	`language` text DEFAULT 'de' NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`preferences` text DEFAULT '' NOT NULL,
	`blocked` integer DEFAULT false NOT NULL,
	`blocked_reason` text DEFAULT '' NOT NULL,
	`search_text` text NOT NULL,
	`legacy_id` text,
	FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `guests_last_name_idx` ON `guests` (`last_name`);--> statement-breakpoint
CREATE INDEX `guests_email_idx` ON `guests` (`email`);--> statement-breakpoint
CREATE INDEX `guests_phone_idx` ON `guests` (`phone`);