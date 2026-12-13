// Scraper TikTok tanpa API key dan tanpa dependency npm (Node >= 18).
// Sumber: embed, halaman profil, lalu oEmbed sebagai fallback caption.
const UA_DESKTOP = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36";
const PAGE_TIMEOUT = 6000;
const OEMBED_TIMEOUT = 5000;
const MAX_VIDEOS = 8;

export class ScrapeError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.name = "ScrapeError";
    this.status = status;
  }
}

function timestampFromId(id) {
  try {
    const timestamp = Number(BigInt(String(id)) >> 32n);
    return timestamp > 1000000000 && timestamp < 4000000000 ? timestamp : null;
  } catch {
    return null;
  }
}

function extractHashtags(value) {
  const seen = new Set();
  const result = [];
  for (const match of String(value || "").matchAll(/#[\p{L}\p{N}_]+/gu)) {
    const key = match[0].toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(match[0]);
  }
  return result;
}

function markPinned(items) {
  const timestamps = items.map((item) => timestampFromId(item.id) || 0);
  let firstChronological = items.length ? items.length - 1 : 0;
  while (
    firstChronological > 0 &&
    timestamps[firstChronological - 1] > timestamps[firstChronological]
  ) {
    firstChronological--;
  }
  return items.map((item, index) => ({
    ...item,
    ts: timestamps[index],
    pinned: index < firstChronological
  }));
}

async function getText(url, { timeout = PAGE_TIMEOUT, accept = "text/html,application/xhtml+xml" } = {}) {
  const response = await fetch(url, {
    headers: {
      "User-Agent": UA_DESKTOP,
      "Accept": accept,
      "Accept-Language": "en-US,en;q=0.9",
      "Referer": "https://www.tiktok.com/"
    },
    redirect: "follow",
    signal: AbortSignal.timeout(timeout)
  });
  return { status: response.status, text: await response.text() };
}

function blockedHint(html) {
  return /captcha|verify to continue|just a moment|cf-chl|access denied|px-captcha|waf/i.test(html || "");
}

function scriptJson(html, idPattern) {
  const expression = new RegExp(
    `<script[^>]*id="${idPattern}"[^>]*>([\\s\\S]*?)<\\/script>`,
    "i"
  );
  const match = String(html || "").match(expression);
  if (!match) return null;
  try {
    return JSON.parse(match[1]);
  } catch {
    return null;
  }
}

async function fromEmbed(username) {
  const url = `https://www.tiktok.com/embed/@${encodeURIComponent(username)}`;
  const { status, text } = await getText(url);
  const info = {
    name: "embed",
    status,
    blocked: blockedHint(text),
    notFound: status === 404 || status === 400
  };
  if (status !== 200) return { info };

  const state = scriptJson(text, "__FRONTITY_CONNECT_STATE__");
  if (!state) return { info };

  const bucket = state?.source?.data || {};
  const expectedKey = `/embed/@${username}`.toLowerCase();
  const key = Object.keys(bucket).find((item) => item.toLowerCase() === expectedKey)
    || Object.keys(bucket).find((item) => item.startsWith("/embed/"));
  const node = key ? bucket[key] : null;
  const user = node?.userInfo;
  if (!user?.uniqueId) return { info: { ...info, notFound: true } };

  return {
    info: { ...info, ok: true },
    user: {
      username: user.uniqueId,
      nickname: user.nickname || "",
      bio: user.signature || "",
      avatar: user.avatarThumbUrl || "",
      verified: Boolean(user.verified),
      privateAccount: Boolean(user.privateAccount),
      followers: Number(user.followerCount) || 0,
      following: Number(user.followingCount) || 0,
      likes: Number(user.heartCount) || 0
    },
    videos: (Array.isArray(node.videoList) ? node.videoList : []).map((video) => ({
      id: String(video.id || ""),
      desc: video.desc || "",
      cover: video.coverUrl || null,
      play: video.playAddr || null,
      playCount: video.playCount ?? null,
      private: Boolean(video.privateItem)
    })).filter((video) => video.id)
  };
}

async function fromProfilePage(username) {
  const url = `https://www.tiktok.com/@${encodeURIComponent(username)}`;
  const { status, text } = await getText(url);
  const info = {
    name: "profil",
    status,
    blocked: blockedHint(text),
    notFound: status === 404
  };
  if (status !== 200) return { info };

  const ids = [...new Set(
    [...text.matchAll(/\/video\/(\d{15,20})/g)].map((match) => match[1])
  )];

  const data = scriptJson(text, "UNIVERSAL_DATA_FOR_REHYDRATION");
  const detail = data?.__DEFAULT_SCOPE__?.["webapp.user-detail"]
    ?? data?.DEFAULT_SCOPE?.["webapp.user-detail"];
  const user = detail?.userInfo?.user;
  const stats = detail?.userInfo?.stats || detail?.userInfo?.statsV2 || {};

  if (!user?.uniqueId) {
    const gone = detail && Number(detail.statusCode) && Number(detail.statusCode) !== 0;
    return { info: { ...info, notFound: Boolean(gone) }, ids };
  }

  return {
    info: { ...info, ok: true },
    ids,
    user: {
      username: user.uniqueId,
      nickname: user.nickname || "",
      bio: user.signature || "",
      avatar: user.avatarLarger || user.avatarMedium || user.avatarThumb || "",
      verified: Boolean(user.verified),
      privateAccount: Boolean(user.privateAccount),
      followers: Number(stats.followerCount) || 0,
      following: Number(stats.followingCount) || 0,
      likes: Number(stats.heartCount) || 0
    }
  };
}

const TIKWM_BASE = "https://www.tikwm.com/api";

async function tikwmGet(path) {
  const response = await fetch(`${TIKWM_BASE}${path}`, {
    headers: {
      "User-Agent": UA_DESKTOP,
      "Accept": "application/json",
      "Accept-Language": "en-US,en;q=0.9"
    },
    signal: AbortSignal.timeout(PAGE_TIMEOUT)
  });
  const text = await response.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* bukan JSON */ }
  return { status: response.status, json };
}

// Sumber cadangan saat TikTok memblokir IP server (anti-bot/captcha).
async function fromTikwm(username) {
  const info = { name: "tikwm" };
  try {
    const query = encodeURIComponent(username);
    const infoRes = await tikwmGet(`/user/info?unique_id=${query}`);
    info.status = infoRes.status;
    const data = infoRes.json?.data;
    const user = data?.user;
    if (!user?.uniqueId) {
      const message = String(infoRes.json?.msg || "");
      info.notFound = /not exist|not found|unique_id|invalid/i.test(message);
      info.error = message || `HTTP ${infoRes.status}`;
      return { info };
    }
    const stats = data.stats || data.statsV2 || {};

    // Batas gratis tikwm: 1 permintaan/detik.
    await new Promise((resolve) => setTimeout(resolve, 1100));

    let videos = [];
    try {
      const postsRes = await tikwmGet(`/user/posts?unique_id=${query}&count=30&cursor=0`);
      const list = postsRes.json?.data?.videos;
      if (Array.isArray(list)) {
        videos = list.map((video) => ({
          id: String(video.video_id || video.id || ""),
          desc: video.title || "",
          cover: video.cover || null,
          play: video.play || null,
          playCount: video.play_count ?? null,
          private: false,
          pinned: Boolean(video.is_top),
          ts: Number(video.create_time) || null
        })).filter((video) => video.id);
      }
    } catch (error) {
      info.postsError = error?.message;
    }

    return {
      info: { ...info, ok: true },
      user: {
        username: user.uniqueId,
        nickname: user.nickname || "",
        bio: user.signature || "",
        avatar: user.avatarLarger || user.avatarMedium || user.avatarThumb || "",
        verified: Boolean(user.verified),
        privateAccount: Boolean(user.privateAccount ?? user.secret),
        followers: Number(stats.followerCount) || 0,
        following: Number(stats.followingCount) || 0,
        likes: Number(stats.heartCount ?? stats.heart) || 0
      },
      videos
    };
  } catch (error) {
    return { info: { ...info, error: error?.message || "gagal" } };
  }
}

async function oembedCaption(username, id) {
  try {
    const videoUrl = `https://www.tiktok.com/@${username}/video/${id}`;
    const url = `https://www.tiktok.com/oembed?url=${encodeURIComponent(videoUrl)}`;
    const { status, text } = await getText(url, {
      timeout: OEMBED_TIMEOUT,
      accept: "application/json"
    });
    if (status !== 200) return null;
    const json = JSON.parse(text);
    return {
      desc: String(json.title || ""),
      cover: json.thumbnail_url || null
    };
  } catch {
    return null;
  }
}

export async function scrapeTikTok(rawUsername) {
  const username = String(rawUsername || "").trim().replace(/^@+/, "");
  if (!/^[\w.]{2,24}$/.test(username)) {
    throw new ScrapeError("Username TikTok tidak valid.", 400);
  }

  const settled = await Promise.allSettled([
    fromEmbed(username),
    fromProfilePage(username)
  ]);

  const embed = settled[0].status === "fulfilled"
    ? settled[0].value
    : { info: { name: "embed", error: settled[0].reason?.message } };
  const profile = settled[1].status === "fulfilled"
    ? settled[1].value
    : { info: { name: "profil", error: settled[1].reason?.message } };

  const needsFallback = !(embed.user || profile.user)
    || (!embed.videos?.length && !profile.ids?.length);
  const tikwm = needsFallback
    ? await fromTikwm(username)
    : { info: { name: "tikwm", skipped: true } };

  const user = embed.user || profile.user || tikwm.user;
  if (!user) {
    console.error("[tiktok-scrape] gagal:", JSON.stringify({
      username,
      embed: embed.info,
      profil: profile.info,
      tikwm: tikwm.info
    }));

    if (embed.info.notFound || profile.info.notFound || tikwm.info.notFound) {
      throw new ScrapeError(`Akun @${username} tidak ditemukan.`, 404);
    }

    const blocked = embed.info.blocked || profile.info.blocked
      || [embed.info.status, profile.info.status].some((status) => status === 403 || status === 429);
    if (blocked) {
      throw new ScrapeError("TikTok memblokir permintaan server (anti-bot/captcha). Coba lagi nanti.", 502);
    }

    if (embed.info.error || profile.info.error) {
      throw new ScrapeError(
        `Gagal menghubungi TikTok: ${embed.info.error || profile.info.error}`,
        502
      );
    }

    throw new ScrapeError(
      `TikTok mengirim halaman tak terduga (embed HTTP ${embed.info.status}, profil HTTP ${profile.info.status}).`,
      502
    );
  }

  let videos = [];
  let source = embed.user ? "embed" : profile.user ? "profil" : "tikwm";

  if (embed.videos?.length) {
    const marked = markPinned(embed.videos);
    // Video pin tidak dihitung sebagai video terbaru untuk pemeriksaan hashtag.
    const newest = marked
      .filter((video) => !video.pinned)
      .sort((a, b) => (b.ts || 0) - (a.ts || 0))
      .slice(0, MAX_VIDEOS);
    videos = newest.map((video) => ({
      ...video,
      hashtags: extractHashtags(video.desc)
    }));
  } else if (!profile.ids?.length && tikwm.videos?.length) {
    const marked = markPinned(tikwm.videos.map((video) => ({
      ...video,
      pinned: false
    })));
    // tikwm memberi penanda pin (is_top) langsung; pakai itu bila ada.
    const newest = tikwm.videos
      .map((video, index) => ({ ...video, ts: video.ts || marked[index].ts }))
      .filter((video) => !video.pinned)
      .sort((a, b) => (b.ts || 0) - (a.ts || 0))
      .slice(0, MAX_VIDEOS);
    videos = newest.map((video) => ({
      ...video,
      hashtags: extractHashtags(video.desc)
    }));
    if (source !== "tikwm") source += "+tikwm";
  } else if (profile.ids?.length) {
    const marked = markPinned(profile.ids.slice(0, 24).map((id) => ({ id })));
    const newest = marked
      .filter((video) => !video.pinned)
      .sort((a, b) => (b.ts || 0) - (a.ts || 0))
      .slice(0, MAX_VIDEOS);
    const captions = await Promise.all(
      newest.map((video) => oembedCaption(username, video.id))
    );

    videos = newest.map((video, index) => ({
      id: video.id,
      desc: captions[index]?.desc || "",
      cover: captions[index]?.cover || null,
      play: null,
      playCount: null,
      private: false,
      ts: video.ts,
      pinned: video.pinned,
      hashtags: extractHashtags(captions[index]?.desc || "")
    }));
    source += "+oembed";
  }

  const outputVideos = videos.map((video) => ({
    id: video.id || null,
    desc: video.desc || "",
    hashtags: video.hashtags || extractHashtags(video.desc),
    createTime: video.ts || timestampFromId(video.id),
    pinned: Boolean(video.pinned),
    url: video.id
      ? `https://www.tiktok.com/@${user.username}/video/${video.id}`
      : null,
    cover: video.cover || null,
    play: video.play || null,
    playCount: video.playCount ?? null,
    private: Boolean(video.private)
  }));

  return {
    profile: {
      username: user.username,
      nickname: user.nickname,
      bio: user.bio,
      avatar: user.avatar,
      verified: user.verified,
      privateAccount: user.privateAccount
    },
    stats: {
      followers: user.followers,
      following: user.following,
      likes: user.likes
    },
    videos: outputVideos,
    source
  };
        }
      
