-- Gymcat schema (Supabase / any Postgres 14+). Safe to run more than once.
create table if not exists saas_plans (
  id uuid primary key, name text not null, price numeric(12,2) not null check (price >= 0),
  member_limit int, login_limit int, sort int not null default 0, active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists gyms (
  id uuid primary key, name text not null, city text, address text, phone text, email text, tax_id text,
  phone_code text not null default '91', currency text not null default 'INR', timezone text not null default 'Asia/Kolkata',
  saas_plan_id uuid not null references saas_plans(id),
  status text not null default 'trial' check (status in ('trial','active','suspended')),
  paid_until date not null, member_seq int not null default 1000, receipt_seq int not null default 0,
  created_at timestamptz not null default now()
);
alter table gyms add column if not exists look text not null default 'bento';
alter table gyms add column if not exists message_note text;
-- How members pay this gym. The Razorpay secret is stored encrypted.
alter table gyms add column if not exists upi_id text;
alter table gyms add column if not exists razorpay_key text;
alter table gyms add column if not exists razorpay_secret text;
-- White label: each gym's own name, colour, opening page and web address.
alter table gyms add column if not exists slug text;
alter table gyms add column if not exists brand_color text;
alter table gyms add column if not exists logo_v int;
alter table gyms add column if not exists cover_v int;
alter table gyms add column if not exists site_on boolean not null default false;
alter table gyms add column if not exists site_plans boolean not null default true;
alter table gyms add column if not exists site_headline text;
alter table gyms add column if not exists site_about text;
alter table gyms add column if not exists site_hours text;
alter table gyms add column if not exists site_instagram text;
alter table gyms add column if not exists custom_domain text;
alter table gyms add column if not exists domain_live boolean not null default false;
update gyms set slug = 'gym-' || left(id::text, 8) where slug is null;
create unique index if not exists gyms_slug on gyms (slug);
create unique index if not exists gyms_domain on gyms (custom_domain);
create table if not exists gym_media (
  id uuid primary key, gym_id uuid not null references gyms(id) on delete cascade, kind text not null check (kind in ('logo','cover')),
  mime text not null, data text not null, unique (gym_id, kind)
);
-- The website banner, designed by the super admin for each gym. site_media holds the version of each picture.
alter table gyms add column if not exists site_design text;
alter table gyms add column if not exists site_media text;
-- The address of this gym's custom-coded website, shown on the gym's own domain. Empty means the built-in page.
alter table gyms add column if not exists custom_site text;
alter table gym_media drop constraint if exists gym_media_kind_check;
alter table gym_media add constraint gym_media_kind_check check (kind in ('logo','cover','banner','banner_phone','shot_a','shot_b','shot_c','shot_d'));
create table if not exists users (
  id uuid primary key, gym_id uuid references gyms(id) on delete cascade, name text not null, email text not null unique,
  password_hash text not null, role text not null check (role in ('admin','owner','manager','desk')),
  active boolean not null default true, token_version int not null default 0, created_at timestamptz not null default now(),
  check ((role = 'admin') = (gym_id is null))
);
create table if not exists plans (
  id uuid primary key, gym_id uuid not null references gyms(id) on delete cascade, name text not null,
  price numeric(12,2) not null check (price >= 0), duration int not null check (duration > 0),
  unit text not null check (unit in ('month','day')), color int not null default 0, active boolean not null default true,
  created_at timestamptz not null default now(), unique (gym_id, id)
);
create table if not exists members (
  id uuid primary key, gym_id uuid not null references gyms(id) on delete cascade, code int not null,
  name text not null, phone text not null, email text, gender text, dob date, address text, goal text,
  emergency_name text, emergency_phone text, notes text, trainer_id uuid, joined_on date not null, frozen_on date,
  archived_at timestamptz, created_at timestamptz not null default now(), unique (gym_id, id), unique (gym_id, code)
);
alter table members add column if not exists lang text check (lang in ('en','hi','bn'));
create unique index if not exists members_phone on members (gym_id, phone) where archived_at is null;
-- Private key in the member's own page link. Null until the gym first shares it.
alter table members add column if not exists portal_token text;
create unique index if not exists members_portal on members (portal_token);
alter table members add column if not exists reminded_on date;
create table if not exists memberships (
  id uuid primary key, gym_id uuid not null, member_id uuid not null, plan_id uuid not null, plan_name text not null,
  price numeric(12,2) not null check (price >= 0), fee numeric(12,2) not null default 0 check (fee >= 0),
  start_date date not null, end_date date not null, created_at timestamptz not null default now(), unique (gym_id, id),
  foreign key (gym_id, member_id) references members (gym_id, id) on delete cascade,
  foreign key (gym_id, plan_id) references plans (gym_id, id), check (end_date >= start_date)
);
-- Personal training is sold on top of a membership: its own plans, price, dates and trainer.
alter table plans add column if not exists kind text not null default 'gym' check (kind in ('gym','pt'));
alter table plans add column if not exists sessions int;
alter table memberships add column if not exists kind text not null default 'gym' check (kind in ('gym','pt'));
alter table memberships add column if not exists sessions int;
alter table memberships add column if not exists trainer_id uuid;
create index if not exists memberships_pt on memberships (gym_id, end_date) where kind = 'pt';
create index if not exists memberships_member on memberships (gym_id, member_id, end_date desc);
create table if not exists payments (
  id uuid primary key, gym_id uuid not null, member_id uuid not null, membership_id uuid not null, receipt_no int not null,
  amount numeric(12,2) not null check (amount > 0), method text not null, paid_on date not null, note text,
  taken_by text, voided_at timestamptz, created_at timestamptz not null default now(), unique (gym_id, receipt_no),
  foreign key (gym_id, member_id) references members (gym_id, id) on delete cascade,
  foreign key (gym_id, membership_id) references memberships (gym_id, id) on delete cascade
);
create index if not exists payments_day on payments (gym_id, paid_on);
create index if not exists payments_member on payments (gym_id, member_id);
-- A member paying from their link. created: checkout opened, claimed: says they paid by UPI, paid, rejected.
create table if not exists pay_orders (
  id text primary key, gym_id uuid not null, member_id uuid not null, plan_id uuid, kind text not null check (kind in ('due','renew')),
  amount numeric(12,2) not null check (amount > 0), status text not null check (status in ('created','claimed','paid','rejected')), reference text,
  created_at timestamptz not null default now(), foreign key (gym_id, member_id) references members (gym_id, id) on delete cascade
);
create index if not exists pay_orders_open on pay_orders (gym_id, status, created_at);
-- Member app: PIN, workouts, personal bests, connections and the feed. Everything stays inside one gym.
alter table gyms add column if not exists feed_on boolean not null default true;
alter table members add column if not exists pin_hash text;
alter table members add column if not exists pin_v int not null default 0;
alter table members add column if not exists social_on boolean not null default false;
alter table members add column if not exists share_bests boolean not null default true;
alter table members add column if not exists feed_seen timestamptz;
create table if not exists workouts (
  id uuid primary key, gym_id uuid not null, member_id uuid not null, day date not null, created_at timestamptz not null default now(),
  unique (gym_id, id), foreign key (gym_id, member_id) references members (gym_id, id) on delete cascade
);
create index if not exists workouts_member on workouts (gym_id, member_id, day desc);
create table if not exists workout_sets (
  id uuid primary key, gym_id uuid not null, member_id uuid not null, workout_id uuid not null, exercise text not null, kind text not null check (kind in ('weight','reps','time','distance')),
  amount numeric(8,2) not null check (amount > 0), reps int, pos int not null, foreign key (gym_id, workout_id) references workouts (gym_id, id) on delete cascade
);
create index if not exists workout_sets_member on workout_sets (gym_id, member_id, exercise);
create table if not exists posts (
  id uuid primary key, gym_id uuid not null, member_id uuid not null, workout_id uuid, type text not null check (type in ('best','moment')), title text not null,
  kind text, amount numeric(8,2), before numeric(8,2), audience text not null check (audience in ('me','friends','gym')), photo boolean not null default false,
  hidden_at timestamptz, created_at timestamptz not null default now(), unique (gym_id, id), foreign key (gym_id, member_id) references members (gym_id, id) on delete cascade
);
create index if not exists posts_feed on posts (gym_id, created_at desc);
create table if not exists post_photos (post_id uuid primary key, gym_id uuid not null, mime text not null, data text not null, foreign key (gym_id, post_id) references posts (gym_id, id) on delete cascade);
create table if not exists post_likes (id uuid primary key, gym_id uuid not null, post_id uuid not null, member_id uuid not null, unique (post_id, member_id), foreign key (gym_id, post_id) references posts (gym_id, id) on delete cascade, foreign key (gym_id, member_id) references members (gym_id, id) on delete cascade);
create table if not exists post_reports (id uuid primary key, gym_id uuid not null, post_id uuid not null, member_id uuid not null, unique (post_id, member_id), foreign key (gym_id, post_id) references posts (gym_id, id) on delete cascade, foreign key (gym_id, member_id) references members (gym_id, id) on delete cascade);
create index if not exists post_reports_gym on post_reports (gym_id);
create table if not exists connections (
  id uuid primary key, gym_id uuid not null, from_id uuid not null, to_id uuid not null, status text not null check (status in ('asked','yes','blocked')), created_at timestamptz not null default now(),
  check (from_id <> to_id), foreign key (gym_id, from_id) references members (gym_id, id) on delete cascade, foreign key (gym_id, to_id) references members (gym_id, id) on delete cascade
);
create unique index if not exists connections_pair on connections (least(from_id, to_id), greatest(from_id, to_id));
create index if not exists connections_gym on connections (gym_id, to_id);
create table if not exists leads (
  id uuid primary key, gym_id uuid not null references gyms(id) on delete cascade, name text not null, phone text not null,
  source text, note text, follow_on date, status text not null default 'new' check (status in ('new','trial','joined','lost')),
  created_at timestamptz not null default now()
);
create index if not exists leads_gym on leads (gym_id, status);
create table if not exists expenses (
  id uuid primary key, gym_id uuid not null references gyms(id) on delete cascade, title text not null, category text not null,
  amount numeric(12,2) not null check (amount > 0), spent_on date not null, created_at timestamptz not null default now()
);
create index if not exists expenses_day on expenses (gym_id, spent_on);
create table if not exists staff (
  id uuid primary key, gym_id uuid not null references gyms(id) on delete cascade, name text not null, phone text,
  job text not null, salary numeric(12,2) not null default 0, joined_on date, archived_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists staff_gym on staff (gym_id);
create table if not exists saas_orders (
  id text primary key, gym_id uuid not null references gyms(id) on delete cascade, saas_plan_id uuid not null references saas_plans(id),
  months int not null, amount numeric(12,2) not null, status text not null default 'created', created_at timestamptz not null default now()
);
create table if not exists saas_payments (
  id uuid primary key, gym_id uuid not null references gyms(id) on delete cascade, plan_name text not null, months int not null,
  amount numeric(12,2) not null, method text not null, reference text unique, paid_on date not null, paid_until date not null,
  created_at timestamptz not null default now()
);
create index if not exists saas_payments_day on saas_payments (paid_on);
create table if not exists settings (id text primary key, value text);
alter table users add column if not exists lang text check (lang in ('en','hi','bn'));
-- Sign-in links from the owner's own website. Each one works once.
create table if not exists used_links (id text primary key, at timestamptz not null default now());
create table if not exists login_attempts (id uuid primary key, email text not null, at timestamptz not null default now());
create index if not exists login_attempts_email on login_attempts (email, at);

-- Supabase exposes public tables through its REST API. RLS with no policies closes that door:
-- only this app's server connection (the table owner) can read or write.
do $$ declare t text; begin
  foreach t in array array['saas_plans','gyms','gym_media','users','plans','members','memberships','payments','pay_orders','leads','expenses','staff','workouts','workout_sets','posts','post_photos','post_likes','post_reports','connections','saas_orders','saas_payments','settings','used_links','login_attempts']
  loop execute format('alter table %I enable row level security', t); end loop;
end $$;
