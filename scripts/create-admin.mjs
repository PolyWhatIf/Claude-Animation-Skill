// Creates (or resets the password of) an admin user. The password is typed hidden and only its bcrypt hash is stored.
import { createClient } from "@supabase/supabase-js";
import bcrypt from "bcryptjs";
import readline from "node:readline";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) { console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local first."); process.exit(1); }

function ask(q, hidden = false) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (hidden) rl._writeToOutput = (s) => { if (s.includes(q)) process.stdout.write(s); };
    rl.question(q, (a) => { rl.close(); if (hidden) process.stdout.write("\n"); resolve(a); });
  });
}

const email = (await ask("Admin email: ")).trim().toLowerCase();
const pw = await ask("Password (min 12 chars): ", true);
const pw2 = await ask("Repeat password: ", true);
if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { console.error("That doesn't look like an email."); process.exit(1); }
if (pw.length < 12) { console.error("Password must be at least 12 characters."); process.exit(1); }
if (pw !== pw2) { console.error("Passwords don't match."); process.exit(1); }

const sb = createClient(url, key, { auth: { persistSession: false } });
const password_hash = await bcrypt.hash(pw, 12);
const { error } = await sb.from("admin_users").upsert({ email, password_hash }, { onConflict: "email" });
if (error) { console.error(error.message); process.exit(1); }
console.log(`✓ Admin ready: ${email}`);
