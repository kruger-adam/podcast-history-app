-- Let users hide episodes from their public page. Sync never touches this column,
-- so a hidden episode stays hidden after later syncs.
alter table episodes add column if not exists hidden boolean not null default false;

-- Hidden episodes are readable only by their owner.
drop policy if exists "Episodes are publicly readable" on episodes;
create policy "Episodes are publicly readable"
  on episodes for select using (not hidden or auth.uid() = user_id);

-- Same for notes and ratings on a hidden episode.
drop policy if exists "Notes are publicly readable" on notes;
create policy "Notes are publicly readable"
  on notes for select using (
    auth.uid() = user_id or not exists (
      select 1 from episodes e
      where e.user_id = notes.user_id and e.episode_uuid = notes.episode_uuid and e.hidden
    )
  );

drop policy if exists "Ratings are publicly readable" on ratings;
create policy "Ratings are publicly readable"
  on ratings for select using (
    auth.uid() = user_id or not exists (
      select 1 from episodes e
      where e.user_id = ratings.user_id and e.episode_uuid = ratings.episode_uuid and e.hidden
    )
  );
