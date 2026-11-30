// Contact-form limits. Kept in a plain lib module (NOT in
// app/contact/actions.ts) because Next.js rejects non-async exports
// from a "use server" file. These limits mirror the
// contact_messages RLS policy in staged migration
// 20261130080000_contact_messages.sql (the policy is the backstop;
// the server action validates the same limits first).
export const CONTACT_NAME_MIN = 2;
export const CONTACT_NAME_MAX = 100;
export const CONTACT_EMAIL_MAX = 254;
export const CONTACT_SUBJECT_MAX = 200;
export const CONTACT_MESSAGE_MIN = 10;
export const CONTACT_MESSAGE_MAX = 5000;
