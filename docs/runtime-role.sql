-- Run after creating the dedicated LOGIN role wishtree_runtime using a secret
-- provisioning channel. This role is used exclusively by the WishTree Worker.
grant usage on schema wishtree to wishtree_runtime;
grant select,insert,update,delete on all tables in schema wishtree to wishtree_runtime;
grant usage,select on all sequences in schema wishtree to wishtree_runtime;

do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'trees','gifts','accounts','sessions','recovery_codes','campaigns','return_claims','audit_log','campaign_locations','vouchers','voucher_results','account_emails','campaign_contacts'
  ] loop
    execute format('drop policy if exists runtime_access on wishtree.%I',tbl);
    execute format('create policy runtime_access on wishtree.%I to wishtree_runtime using (true) with check (true)',tbl);
  end loop;
end $$;

grant execute on function wishtree.open_voucher(uuid,text,integer,boolean) to wishtree_runtime;
grant execute on function wishtree.assign_scene_slot() to wishtree_runtime;

grant select,insert on wishtree.campaign_review_events to wishtree_runtime;
revoke update,delete on wishtree.campaign_review_events from wishtree_runtime;
drop policy if exists runtime_access on wishtree.campaign_review_events;
create policy runtime_access on wishtree.campaign_review_events to wishtree_runtime using (true) with check (true);

grant select,insert on wishtree.account_admin_events to wishtree_runtime;
revoke update,delete on wishtree.account_admin_events from wishtree_runtime;
drop policy if exists runtime_access on wishtree.account_admin_events;
create policy runtime_access on wishtree.account_admin_events to wishtree_runtime using (true) with check (true);

grant select,insert,update on wishtree.privacy_requests to wishtree_runtime;
revoke delete on wishtree.privacy_requests from wishtree_runtime;
drop policy if exists runtime_access on wishtree.privacy_requests;
create policy runtime_access on wishtree.privacy_requests to wishtree_runtime using (true) with check (true);

grant select,insert,update on wishtree.wish_reports to wishtree_runtime;
revoke delete on wishtree.wish_reports from wishtree_runtime;
drop policy if exists runtime_access on wishtree.wish_reports to wishtree_runtime;
create policy runtime_access on wishtree.wish_reports to wishtree_runtime using (true) with check (true);
