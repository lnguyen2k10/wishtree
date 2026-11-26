alter table wishtree.gifts
  add column card_art text check(card_art in ('gold','forest','tet')),
  add column card_music text check(card_music in ('gentle','celebration'));
