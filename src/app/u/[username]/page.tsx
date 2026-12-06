export const dynamic = "force-dynamic";

import { createServiceClient } from "@/lib/supabase/server";
import { notFound } from "next/navigation";
import type { Episode, Note, Rating, SyncState } from "@/lib/types";
import LocalDate from "@/components/LocalDate";
import ShareLink from "@/components/ShareLink";
import ExpandLinkedNote from "@/components/ExpandLinkedNote";
import ShowAllPodcasts from "@/components/ShowAllPodcasts";

const TOP_PODCASTS = 5;

interface Props {
  params: Promise<{ username: string }>;
}

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  if (mins < 120) return `${mins} min`;
  const hours = mins / 60;
  if (hours < 48) return `${hours.toFixed(1)} hrs`;
  return `${(mins / (24 * 60)).toFixed(1)} days`;
}

const COLLAPSED_PODCAST_UUIDS = new Set([
  "50cf73a0-6e7f-0137-f267-1d245fc5f9cf", // Harry Potter and the Methods of Rationality Audiobook
]);

interface CollapsedPodcast {
  podcast_uuid: string;
  podcast_title: string;
  episode_count: number;
  total_listened: number;
  latest_listened_date: string;
}

function buildCollapsedPodcasts(episodes: Episode[]): CollapsedPodcast[] {
  const map = new Map<string, CollapsedPodcast>();
  for (const ep of episodes) {
    if (!COLLAPSED_PODCAST_UUIDS.has(ep.podcast_uuid)) continue;
    const existing = map.get(ep.podcast_uuid);
    if (existing) {
      existing.episode_count++;
      existing.total_listened += ep.played_up_to || 0;
      if (ep.listened_date > existing.latest_listened_date) {
        existing.latest_listened_date = ep.listened_date;
      }
    } else {
      map.set(ep.podcast_uuid, {
        podcast_uuid: ep.podcast_uuid,
        podcast_title: ep.podcast_title,
        episode_count: 1,
        total_listened: ep.played_up_to || 0,
        latest_listened_date: ep.listened_date,
      });
    }
  }
  return Array.from(map.values());
}

type FeedItem =
  | { kind: "episode"; data: Episode; sortDate: string }
  | { kind: "collapsed"; data: CollapsedPodcast; sortDate: string };

function groupByMonth(items: FeedItem[]): Map<string, FeedItem[]> {
  const groups = new Map<string, FeedItem[]>();
  for (const item of items) {
    const key = new Date(item.sortDate).toLocaleString("en-US", {
      month: "long",
      year: "numeric",
    });
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(item);
  }
  return groups;
}

function getPodcastStats(episodes: Episode[]) {
  const stats = new Map<string, { episodes: number; time: number; first: string; last: string; podcast_uuid: string }>();
  for (const ep of episodes) {
    const name = ep.podcast_title || "Unknown";
    if (!stats.has(name)) {
      stats.set(name, { episodes: 0, time: 0, first: ep.listened_date, last: ep.listened_date, podcast_uuid: ep.podcast_uuid });
    }
    const s = stats.get(name)!;
    s.episodes++;
    s.time += ep.played_up_to || ep.duration;
    if (ep.listened_date < s.first) s.first = ep.listened_date;
    if (ep.listened_date > s.last) s.last = ep.listened_date;
  }
  return Array.from(stats.entries()).sort((a, b) => b[1].time - a[1].time);
}

function getEpisodesByPodcast(episodes: Episode[]): Map<string, Episode[]> {
  const map = new Map<string, Episode[]>();
  for (const ep of episodes) {
    const name = ep.podcast_title || "Unknown";
    if (!map.has(name)) map.set(name, []);
    map.get(name)!.push(ep);
  }
  for (const list of map.values()) {
    list.sort((a, b) => b.listened_date.localeCompare(a.listened_date));
  }
  return map;
}

function formatMinutes(mins: number): string {
  if (mins < 120) return `${Math.round(mins).toLocaleString()} min`;
  if (mins < 2 * 24 * 60) return `${(mins / 60).toFixed(1)} hrs`;
  return `${(mins / (24 * 60)).toFixed(1)} days`;
}

export default async function ProfilePage({ params }: Props) {
  const { username } = await params;
  const service = createServiceClient();

  const { data: profile } = await service
    .from("profiles")
    .select("id, username, display_name")
    .eq("username", username)
    .single();

  if (!profile) notFound();

  const [episodesResult, notesResult, ratingsResult, syncStateResult] = await Promise.all([
    service
      .from("episodes")
      .select("*")
      .eq("user_id", profile.id)
      .or("played_up_to.gte.60,duration.gte.60")
      .order("listened_date", { ascending: false }),
    service.from("notes").select("*").eq("user_id", profile.id),
    service.from("ratings").select("*").eq("user_id", profile.id),
    service.from("sync_state").select("*").eq("user_id", profile.id).maybeSingle(),
  ]);

  const episodes = (episodesResult.data || []) as Episode[];
  const notesMap = new Map<string, Note>(
    ((notesResult.data || []) as Note[]).map((n) => [n.episode_uuid, n])
  );
  const ratingsMap = new Map<string, Rating>(
    ((ratingsResult.data || []) as Rating[]).map((r) => [r.episode_uuid, r])
  );
  const syncState = syncStateResult.data as SyncState | null;

  const totalMinutes = Math.floor(
    episodes.reduce((sum, ep) => sum + (ep.played_up_to || ep.duration), 0) / 60
  );
  const podcastSet = new Set(episodes.map((ep) => ep.podcast_title));
  const timeStr = formatMinutes(totalMinutes);

  // Pocket Casts' account-wide stats give us actual wall-clock listening
  // time separately from playback-speed-adjusted time. We use the ratio
  // between them to estimate real time spent from the content-duration
  // total above (`timeStr`), which is measured as if played at 1x.
  const avgSpeedNum =
    syncState && syncState.time_listened > 0
      ? (syncState.time_listened + syncState.time_variable_speed) / syncState.time_listened
      : null;
  const avgSpeed = avgSpeedNum ? avgSpeedNum.toFixed(1) : null;
  const actualTimeStr = avgSpeedNum ? formatMinutes(totalMinutes / avgSpeedNum) : null;

  const collapsedPodcasts = buildCollapsedPodcasts(episodes);
  const collapsedUuids = new Set(collapsedPodcasts.map((p) => p.podcast_uuid));
  const normalEpisodes = episodes.filter((ep) => !collapsedUuids.has(ep.podcast_uuid));

  const feedItems: FeedItem[] = [
    ...normalEpisodes.map((ep) => ({ kind: "episode" as const, data: ep, sortDate: ep.listened_date })),
    ...collapsedPodcasts.map((p) => ({ kind: "collapsed" as const, data: p, sortDate: p.latest_listened_date })),
  ].sort((a, b) => b.sortDate.localeCompare(a.sortDate));

  const monthGroups = groupByMonth(feedItems);
  const podcastStats = getPodcastStats(episodes);
  const episodesByPodcast = getEpisodesByPodcast(episodes);
  const maxTime = podcastStats[0]?.[1].time || 1;

  const displayName = profile.display_name || profile.username;

  const renderPodcastRow = ([name, ps]: (typeof podcastStats)[number]) => {
    const pct = (ps.time / maxTime) * 100;
    const artworkUrl = `https://static.pocketcasts.com/discover/images/webp/200/${ps.podcast_uuid}.webp`;
    const sameMonth =
      ps.first.slice(0, 7) === ps.last.slice(0, 7);
    const podcastEpisodes = episodesByPodcast.get(name) || [];
    return (
      <details key={name} className="podcast-row-details">
        <summary className="podcast-row">
          <img className="podcast-row-art" src={artworkUrl} alt={name} loading="lazy" />
          <div className="podcast-row-info">
            <div className="podcast-row-name">{name}</div>
            <div className="podcast-row-meta">
              {ps.episodes} ep · {formatDuration(ps.time)} ·{" "}
            {sameMonth
              ? <LocalDate iso={ps.last} format="short" />
              : <><LocalDate iso={ps.first} format="short" /> – <LocalDate iso={ps.last} format="short" /></>
            }
            </div>
            <div className="podcast-bar-bg">
              <div className="podcast-bar" style={{ width: `${pct.toFixed(0)}%` }} />
            </div>
          </div>
        </summary>
        <div className="podcast-row-episodes">
          {podcastEpisodes.map((ep) => {
            const played = ep.played_up_to || ep.duration;
            return (
              <div key={ep.episode_uuid} className="podcast-episode-row">
                <span className="podcast-episode-title">{ep.title}</span>
                <span className="podcast-episode-meta">
                  <LocalDate iso={ep.listened_date} format="date" /> · {formatDuration(played)}
                </span>
              </div>
            );
          })}
        </div>
      </details>
    );
  };

  return (
    <div className="container">
      <ExpandLinkedNote />
      <div className="profile-cta-banner">
        Automatically sync and share your Pocket Casts listening history —{" "}
        <a href="/signup">create your page</a>
      </div>
      <h1>{displayName}&apos;s Podcast History</h1>
      <p className="subtitle">What they&apos;ve been listening to lately</p>

      <div className="stats">
        <div className="stat">
          <span className="stat-num">{episodes.length.toLocaleString()}</span>
          episodes
        </div>
        <div className="stat">
          <span className="stat-num">{podcastSet.size.toLocaleString()}</span>
          podcasts
        </div>
        <div
          className="stat"
          title="Total episode duration played, counted as if listened at 1x speed — not necessarily how much real time was spent listening."
        >
          <span className="stat-num">{timeStr}</span>
          of content
        </div>
        {actualTimeStr && (
          <div
            className="stat"
            title="Estimated real time spent listening, based on average playback speed."
          >
            <span className="stat-num">{actualTimeStr}</span>
            actual time (est.)
          </div>
        )}
        {avgSpeed && (
          <div className="stat">
            <span className="stat-num">{avgSpeed}x</span>
            avg speed
          </div>
        )}
      </div>

      {podcastStats.length > 0 && (
        <div className="podcast-stats">
          <h2 className="month-header">Top podcasts</h2>
          <div className="podcast-list">
            {podcastStats.slice(0, TOP_PODCASTS).map(renderPodcastRow)}
            {podcastStats.length > TOP_PODCASTS && (
              <ShowAllPodcasts total={podcastStats.length}>
                {podcastStats.slice(TOP_PODCASTS).map(renderPodcastRow)}
              </ShowAllPodcasts>
            )}
          </div>
        </div>
      )}

      {Array.from(monthGroups.entries()).map(([month, items]) => (
        <div key={month}>
          <h2 className="month-header">{month}</h2>
          {items.map((item) => {
            if (item.kind === "collapsed") {
              const p = item.data;
              const note = notesMap.get(p.podcast_uuid);
              const artworkUrl = `https://static.pocketcasts.com/discover/images/webp/200/${p.podcast_uuid}.webp`;
              return (
                <div key={p.podcast_uuid} id={p.podcast_uuid} className="episode">
                  <img className="episode-art" src={artworkUrl} alt={p.podcast_title} loading="lazy" />
                  <div className="episode-info">
                    <div className="episode-podcast">{p.podcast_title}</div>
                    <div className="episode-meta">
                      <span>{p.episode_count} episodes · {formatDuration(p.total_listened)} listened</span>
                    </div>
                    {note && (note.reason || note.takeaways) && (
                      <NoteDisplay reason={note.reason} takeaways={note.takeaways} slug={p.podcast_uuid} />
                    )}
                  </div>
                </div>
              );
            }

            const ep = item.data;
            const note = notesMap.get(ep.episode_uuid);
            const ratingEntry = ratingsMap.get(ep.episode_uuid);
            const played = ep.played_up_to || ep.duration;
            const durationMin = Math.floor(ep.duration / 60);
            const playedMin = Math.floor(played / 60);
            const durationStr = durationMin
              ? playedMin < durationMin - 1
                ? `${playedMin}/${durationMin} min`
                : `✓ ${durationMin} min`
              : "";
            const artworkUrl = `https://static.pocketcasts.com/discover/images/webp/200/${ep.podcast_uuid}.webp`;

            return (
              <div key={ep.episode_uuid} id={ep.episode_uuid} className="episode">
                <img className="episode-art" src={artworkUrl} alt={ep.podcast_title} loading="lazy" />
                <div className="episode-info">
                  <div className="episode-podcast">{ep.podcast_title}</div>
                  <a
                    className="episode-title"
                    href={`https://www.google.com/search?q=${encodeURIComponent(ep.podcast_title + " " + ep.title)}&btnI`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {ep.title}
                  </a>
                  <div className="episode-meta">
                    {ep.published_at && <span><LocalDate iso={ep.published_at} format="date" /></span>}
                    {durationStr && <span>{durationStr}</span>}
                  </div>
                  {ratingEntry && (
                    <div className="episode-rating" aria-label={`Rated ${ratingEntry.rating} of 5`}>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <span key={n} className={n <= ratingEntry.rating ? "star-on" : "star-off"}>★</span>
                      ))}
                    </div>
                  )}
                  {note && (note.reason || note.takeaways) && (
                    <NoteDisplay reason={note.reason} takeaways={note.takeaways} slug={ep.episode_uuid} />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ))}

      <div className="footer">
        Last synced: <LocalDate iso={syncState?.last_synced ?? null} /><br />
        Powered by Pocket Casts
        <div style={{ marginTop: "1rem" }}>
          <a href="/signup" style={{ color: "var(--text-dim)", textDecoration: "underline" }}>
            Create your own listening history page →
          </a>
        </div>
      </div>
    </div>
  );
}

function NoteDisplay({
  reason,
  takeaways,
  slug,
}: {
  reason: string | null;
  takeaways: string | null;
  slug: string;
}) {
  const parts: string[] = [];
  if (reason) parts.push(`<span class="note-label">Why I listened:</span> ${linkify(escapeHtml(reason))}`);
  if (takeaways) parts.push(`<span class="note-label">Takeaways:</span> ${linkify(escapeHtml(takeaways))}`);
  const fullHtml = parts.join("<br>");

  const firstText = reason || takeaways || "";
  const previewLimit = 120;

  if (firstText.length <= previewLimit && !(reason && takeaways)) {
    return (
      <div className="episode-notes">
        <span dangerouslySetInnerHTML={{ __html: fullHtml }} />
        <ShareLink slug={slug} />
      </div>
    );
  }

  const preview = firstText.slice(0, previewLimit).replace(/\s\S+$/, "") + "...";
  const firstLabel = reason ? "Why I listened" : "Takeaways";
  const previewHtml = `<span class="note-label">${firstLabel}:</span> ${escapeHtml(preview)}`;

  return (
    <div className="episode-notes">
      <span className="note-preview">
        <span dangerouslySetInnerHTML={{ __html: previewHtml }} />{" "}
        <span className="note-toggle">more</span>
      </span>
      <div className="note-full">
        <span dangerouslySetInnerHTML={{ __html: fullHtml }} />{" "}
        <span className="note-toggle">less</span>
      </div>
      <ShareLink slug={slug} />
    </div>
  );
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/\n/g, "<br>");
}

// Turns URLs in already-escaped text into links. Runs after escapeHtml, so the
// URL can't contain raw quotes or tags; trailing punctuation stays outside the link.
function linkify(escaped: string): string {
  return escaped.replace(
    /https?:\/\/(?:(?!&quot;|&lt;|&gt;)[^\s<])+/g,
    (match) => {
      const url = match.replace(/[.,;:!?)\]]+$/, "");
      const rest = match.slice(url.length);
      return `<a href="${url}" target="_blank" rel="noopener noreferrer">${url}</a>${rest}`;
    }
  );
}
