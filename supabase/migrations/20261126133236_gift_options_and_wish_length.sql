alter table wishtree.gifts
  drop constraint gifts_wish_check,
  drop constraint gifts_style_check,
  add constraint gifts_wish_check check (char_length(wish) between 1 and 500),
  add constraint gifts_style_check check (style between 0 and 5),
  add column anonymous boolean not null default false;
