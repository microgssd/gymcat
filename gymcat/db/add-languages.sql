-- For a database that is already live. Paste into Supabase > SQL Editor > Run, once. Safe to run again.
alter table users add column if not exists lang text check (lang in ('en','hi','bn'));
alter table members add column if not exists lang text check (lang in ('en','hi','bn'));
