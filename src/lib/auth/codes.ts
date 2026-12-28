/**
 * Emailed sign-in codes (server only). Supabase makes the code, emails it and checks it; who's allowed in and staying
 * signed in are ours (./actions).
 */
import { createAdminClient } from "@/lib/supabase";

/** The sandbox has no email, so its code is fixed. Never read in production. */
const testCode = () => (process.env.NODE_ENV === "production" ? undefined : process.env.SIGN_IN_TEST_CODE);

export async function emailCode(email: string): Promise<void> {
  if (testCode()) return;
  const { auth } = createAdminClient();
  // Confirmed from the start, so everyone gets the same email, whether it's their first time or not.
  const made = await auth.admin.createUser({ email, email_confirm: true });
  if (made.error && made.error.code !== "email_exists") throw made.error;
  const sent = await auth.signInWithOtp({ email, options: { shouldCreateUser: false } });
  if (sent.error) throw sent.error;
}

export async function codeIsRight(email: string, code: string): Promise<boolean> {
  const test = testCode();
  if (test) return code === test;
  const { data, error } = await createAdminClient().auth.verifyOtp({ email, token: code, type: "email" });
  return !error && data.user?.email?.toLowerCase() === email;
}

/** Forgets the email at Supabase too, when someone deletes their account. */
export async function forgetEmail(email: string): Promise<void> {
  if (testCode()) return;
  const { auth } = createAdminClient();
  // There's no lookup by email. Making a link returns the user, and sends nothing.
  const { data } = await auth.admin.generateLink({ type: "magiclink", email });
  if (data.user) await auth.admin.deleteUser(data.user.id);
}
