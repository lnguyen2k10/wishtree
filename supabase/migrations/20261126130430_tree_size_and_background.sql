alter table wishtree.trees
  add column tree_size text not null default 'medium'
    check (tree_size in ('small','medium','large')),
  add column background_photo text
    check (length(background_photo) <= 1200000 and left(background_photo,23) = 'data:image/jpeg;base64,'),
  add column background_version uuid,
  add constraint trees_background_pair check ((background_photo is null) = (background_version is null));
