alter table wishtree.trees add column if not exists backdrop text not null default 'outdoor'
  check(backdrop in ('outdoor','lodge','studio'));
alter table wishtree.trees add column if not exists garland text not null default 'gold'
  check(garland in ('gold','rainbow','off'));
alter table wishtree.trees add column if not exists music text not null default 'gentle'
  check(music in ('gentle','celebration','off'));
alter table wishtree.trees add column if not exists next_scene_slot integer not null default 0
  check(next_scene_slot between 0 and 1000);
alter table wishtree.gifts add column if not exists scene_slot integer
  check(scene_slot between 0 and 999);

-- Backfill each tree in a stable order, including gifts that have been hidden.
with ranked as (
  select g.id,row_number() over(partition by g.tree_slug order by g.created_at,g.id)-1 as slot
  from wishtree.gifts g
  where not exists(select 1 from wishtree.gifts a where a.tree_slug=g.tree_slug and a.scene_slot is not null)
)
update wishtree.gifts g set scene_slot=ranked.slot from ranked where ranked.id=g.id and ranked.slot<1000;

update wishtree.trees t set next_scene_slot=slots.next
from (select tree_slug,max(scene_slot)+1 as next from wishtree.gifts where scene_slot is not null group by tree_slug) slots
where t.slug=slots.tree_slug and t.next_scene_slot<slots.next;

create unique index if not exists gifts_tree_scene_slot on wishtree.gifts(tree_slug,scene_slot) where scene_slot is not null;

create or replace function wishtree.assign_scene_slot() returns trigger
language plpgsql security invoker set search_path=pg_catalog,wishtree
as $$
declare chosen integer;
begin
  if tg_op='UPDATE' and new.tree_slug=old.tree_slug then return new; end if;
  update wishtree.trees set next_scene_slot=next_scene_slot+1
    where slug=new.tree_slug and next_scene_slot<1000 returning next_scene_slot-1 into chosen;
  update wishtree.gifts set scene_slot=chosen where id=new.id;
  return new;
end;
$$;
drop trigger if exists assign_scene_slot on wishtree.gifts;
create trigger assign_scene_slot after insert or update of tree_slug on wishtree.gifts
for each row execute function wishtree.assign_scene_slot();
revoke all on function wishtree.assign_scene_slot() from public;
