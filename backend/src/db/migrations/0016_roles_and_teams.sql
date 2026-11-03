CREATE TABLE "roles" (
	"id" serial PRIMARY KEY NOT NULL,
	"key" varchar(50) NOT NULL,
	"name" varchar(100) NOT NULL,
	"is_system" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "roles_key_unique" UNIQUE("key")
);
--> statement-breakpoint
CREATE TABLE "team_members" (
	"team_id" integer NOT NULL,
	"user_id" integer NOT NULL,
	CONSTRAINT "team_members_team_id_user_id_pk" PRIMARY KEY("team_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "teams" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(100) NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_roles" (
	"user_id" integer PRIMARY KEY NOT NULL,
	"role_id" integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "role" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "app_settings" ADD COLUMN "employee_team_id" integer;--> statement-breakpoint
ALTER TABLE "app_settings" ADD COLUMN "company_team_id" integer;--> statement-breakpoint
ALTER TABLE "team_members" ADD CONSTRAINT "team_members_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_members" ADD CONSTRAINT "team_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_role_id_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."roles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "team_members_user_id_idx" ON "team_members" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "teams_name_unique" ON "teams" USING btree (lower("name"));--> statement-breakpoint
CREATE INDEX "user_roles_role_id_idx" ON "user_roles" USING btree ("role_id");--> statement-breakpoint
ALTER TABLE "app_settings" ADD CONSTRAINT "app_settings_employee_team_id_teams_id_fk" FOREIGN KEY ("employee_team_id") REFERENCES "public"."teams"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_settings" ADD CONSTRAINT "app_settings_company_team_id_teams_id_fk" FOREIGN KEY ("company_team_id") REFERENCES "public"."teams"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
-- Backfill. The system roles; their permissions are in lib/permissions.ts
INSERT INTO "roles" ("key", "name", "is_system")
VALUES ('tenant_admin', 'Tenant admin', true), ('user', 'User', true), ('viewer', 'Viewer', true);--> statement-breakpoint
-- Old roles: it -> Tenant admin; admin and hr -> User (plus a team, below). users.role stays until a later release
INSERT INTO "user_roles" ("user_id", "role_id")
SELECT u.id, r.id
FROM "users" u
JOIN "roles" r ON r.key = CASE u.role::text WHEN 'it' THEN 'tenant_admin' ELSE 'user' END;--> statement-breakpoint
-- The departments become teams, which route reminders
INSERT INTO "teams" ("name") VALUES ('HR'), ('Administrative');--> statement-breakpoint
INSERT INTO "team_members" ("team_id", "user_id")
SELECT t.id, u.id
FROM "users" u
JOIN "teams" t ON t.name = CASE u.role::text WHEN 'hr' THEN 'HR' WHEN 'admin' THEN 'Administrative' END;--> statement-breakpoint
-- HR gets employee items; Administrative gets company certificates and equipment
UPDATE "app_settings"
SET "employee_team_id" = (SELECT id FROM "teams" WHERE name = 'HR'),
    "company_team_id" = (SELECT id FROM "teams" WHERE name = 'Administrative');
