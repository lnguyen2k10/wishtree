alter table wishtree.gifts add column if not exists sender_account_id uuid references wishtree.accounts(id);
alter table wishtree.gifts add column if not exists reply_to uuid references wishtree.gifts(id);
create unique index if not exists gifts_single_reply_idx on wishtree.gifts(reply_to);
