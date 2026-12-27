import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

const url = process.env.DATABASE_URL ?? "";
if (!/127\.0\.0\.1:54329/.test(url)) throw new Error(`Refusing to migrate a non-sandbox database: ${url}`);
const client = postgres(url, { max: 1, onnotice: () => {} });
await migrate(drizzle(client), { migrationsFolder: "./drizzle" });
// Tests empty every table, and with it person 1, whom everything belongs to while accounts are off. So put them back.
await client.unsafe(`
  create or replace function sandbox_first_person() returns trigger language plpgsql as $$ begin
    insert into people (id, can_invite, joined_at) values (1, true, now()) on conflict do nothing;
    perform setval(pg_get_serial_sequence('people', 'id'), 1);
    return null;
  end $$;
  create or replace trigger first_person after truncate on people execute function sandbox_first_person();`);
await client.end();
console.log("sandbox: migrated");
