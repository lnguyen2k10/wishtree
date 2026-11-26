create table if not exists wishtree.account_emails (
  account_id uuid primary key references wishtree.accounts(id),
  verified_email text,
  pending_email text,
  verify_hash text,
  verify_expires_at timestamptz,
  reset_hash text,
  reset_expires_at timestamptz,
  reset_sent_at timestamptz
);
alter table wishtree.account_emails enable row level security;
