const $ = (selector) => document.querySelector(selector);
let config = null;
let currentProfile = null;
let checking = false;

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}
function normalize(value) {
  return String(value || "").toLocaleLowerCase("id").trim();
}
function matchesAny(haystack, options) {
  const source = normalize(haystack);
  return (Array.isArray(options) ? options : []).some((item) => {
    const candidate = normalize(item);
    return candidate && source.includes(candidate);
  });
}
function setMessage(message, type = "") {
  const element = $("#lookup-message");
  element.textContent = message;
  element.className = `status-message ${type}`;
}
function formatNumber(value) {
  return new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(Number(value || 0));
}
function avatarMarkup(profile) {
  const src = profile.avatar ? escapeHtml(profile.avatar) : "";
  return `<img class="avatar" src="${src}" alt="" onerror="this.style.visibility='hidden'">`;
}
function showProfile(profile) {
  $("#profile-result").classList.remove("hidden");
  $("#profile-result").innerHTML = `<div class="profile-head">${avatarMarkup(profile)}
    <div><h3>${escapeHtml(profile.nickname || profile.username)} ${profile.verified ? "✓" : ""}</h3>
    <p>@${escapeHtml(profile.username)}</p></div></div>
    <div class="profile-stats"><span><b>${formatNumber(currentProfile.stats.followers)}</b> Pengikut</span>
    <span><b>${formatNumber(currentProfile.stats.following)}</b> Mengikuti</span>
    <span><b>${formatNumber(currentProfile.stats.likes)}</b> Suka</span></div>`;
}
function showRequirements() {
  $("#username-panel").classList.add("hidden");
  $("#age-panel").classList.add("hidden");
  $("#requirements-panel").classList.remove("hidden");
  $("#step-indicator-1").classList.remove("active");
  $("#step-indicator-2").classList.add("active");
  const profile = currentProfile.profile;
  $("#selected-profile").innerHTML = `${avatarMarkup(profile)}<div><strong>${escapeHtml(profile.nickname || profile.username)}</strong><small>@${escapeHtml(profile.username)}</small></div>`;
  renderCopyList("#cn-list", config.requirements.cn);
  renderCopyList("#bio-list", config.requirements.bio);
  renderCopyList("#hashtag-list", config.requirements.hashtags);
}
function renderCopyList(selector, items) {
  const list = Array.isArray(items) ? items : [];
  $(selector).innerHTML = list.length ? list.map((item) =>
    `<div class="copy-item"><span>${escapeHtml(item)}</span><button type="button" data-copy="${encodeURIComponent(item)}">Salin</button></div>`
  ).join("") : '<p class="muted">Belum ada persyaratan. Atur melalui public/config.json.</p>';
  $(selector).querySelectorAll("[data-copy]").forEach((button) => {
    button.addEventListener("click", async () => {
      const value = decodeURIComponent(button.dataset.copy);
      try {
        await navigator.clipboard.writeText(value);
        button.textContent = "Tersalin";
        setTimeout(() => { button.textContent = "Salin"; }, 1300);
      } catch {
        button.textContent = "Gagal";
      }
    });
  });
}
async function fetchProfile(username) {
  const response = await fetch(`/api/profile?username=${encodeURIComponent(username)}`);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Gagal mengambil data TikTok.");
  return data;
}
function renderCheckResult(latest, checks, passed, videoCount, foundTags, minimumFollowers) {
  const bioText = latest.profile.bio ? "Bio terdeteksi; tidak diwajibkan." : "Bio kosong; tetap diperbolehkan.";
  $("#check-result").innerHTML = `<div class="result-heading"><h3>${passed ? "Syarat akun TikTok terpenuhi" : "Syarat akun belum terpenuhi"}</h3>
    <p>${passed ? "Pemeriksaan akun berhasil. Lanjutkan ke verifikasi umur." : "Perbaiki persyaratan wajib yang belum sesuai, lalu periksa kembali."}</p></div>
    ${checks.map((item) => `<div class="result-row"><div><strong>${item.label}</strong><small>${escapeHtml(item.detail)}</small></div><strong class="${item.optional ? "optional" : item.pass ? "pass" : "fail"}">${item.optional ? "OPSIONAL" : item.pass ? "LOLOS" : "BELUM"}</strong></div>`).join("")}
    <div class="result-note">Hashtag diperiksa dari ${videoCount} video terbaru yang caption-nya berhasil dibaca. Hashtag yang terbaca: ${escapeHtml(foundTags.join(", ") || "tidak ditemukan")}. ${escapeHtml(bioText)} Batas minimal follower: ${minimumFollowers}.</div>`;
}

$("#username-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const username = $("#username").value.trim().replace(/^@+/, "");
  try {
    sessionStorage.removeItem("kizoku_tiktok_passed");
    sessionStorage.removeItem("kizoku_age_verified");
  } catch {}
  if (!/^[\w.]{2,24}$/.test(username)) {
    setMessage("Username TikTok tidak valid.", "error");
    return;
  }
  const button = $("#username-form button");
  button.disabled = true;
  button.textContent = "Memeriksa...";
  $("#profile-result").classList.add("hidden");
  $("#requirements-panel").classList.add("hidden");
  $("#age-panel").classList.add("hidden");
  $("#check-result").classList.add("hidden");
  setMessage("Mengambil data profil TikTok. Mohon tunggu...");
  try {
    currentProfile = await fetchProfile(username);
    showProfile(currentProfile.profile);
    setMessage("Profil berhasil ditemukan. Lanjutkan ke persyaratan.", "success");
    const continueButton = document.createElement("button");
    continueButton.className = "button primary";
    continueButton.type = "button";
    continueButton.textContent = "Lanjut ke persyaratan →";
    continueButton.style.marginTop = "15px";
    continueButton.addEventListener("click", showRequirements);
    $("#profile-result").appendChild(continueButton);
  } catch (error) {
    setMessage(error.message, "error");
  } finally {
    button.disabled = false;
    button.textContent = "Periksa akun";
  }
});

$("#change-user").addEventListener("click", () => {
  $("#requirements-panel").classList.add("hidden");
  $("#age-panel").classList.add("hidden");
  $("#username-panel").classList.remove("hidden");
  $("#step-indicator-1").classList.add("active");
  $("#step-indicator-2").classList.remove("active");
  $("#check-result").classList.add("hidden");
});

$("#run-check").addEventListener("click", async () => {
  if (!currentProfile || checking) return;
  checking = true;
  const button = $("#run-check");
  button.disabled = true;
  button.textContent = "Memeriksa...";
  $("#check-result").classList.remove("hidden");
  $("#age-panel").classList.add("hidden");
  $("#check-result").innerHTML = '<div class="result-heading"><h3>Pemeriksaan sedang berlangsung</h3><p>Mengambil ulang profil TikTok, follower, dan video terbaru...</p></div>';

  try {
    // Selalu ambil ulang data untuk pemeriksaan akhir, bukan memakai data awal saja.
    const latest = await fetchProfile(currentProfile.profile.username);
    currentProfile = latest;
    const requirements = config.requirements || {};
    const rules = config.selection || {};
    const minimumFollowers = Math.max(0, Number(rules.minimumFollowers ?? 30));
    const followerCount = Number(latest.stats?.followers || 0);
    const followerPass = followerCount >= minimumFollowers;

    const nicknamePass = matchesAny(latest.profile?.nickname, requirements.cn);
    const videoLimit = Math.max(1, Math.min(8, Number(rules.videosToCheck) || 8));
    // Video pin dikeluarkan agar pemeriksaan mengutamakan unggahan terbaru biasa.
    const videos = (latest.videos || []).filter((video) => !video.pinned).slice(0, videoLimit);
    const allowedTags = (requirements.hashtags || []).map(normalize).filter(Boolean);
    const foundTags = [...new Set(videos.flatMap((video) =>
      (video.hashtags || []).map(normalize)
    ))];
    const hashtagPass = allowedTags.some((tag) => foundTags.includes(tag));

    const bioPass = matchesAny(latest.profile?.bio, requirements.bio);
    const checks = [
      { label: "Nickname / CN", pass: nicknamePass, detail: `Minimal satu CN cocok: ${(requirements.cn || []).join(" / ") || "daftar CN belum diatur"}` },
      { label: "Hashtag video terbaru", pass: hashtagPass, detail: `${videos.length} video non-pin diperiksa · pilihan: ${(requirements.hashtags || []).join(", ") || "belum diatur"}` },
      { label: "Minimal followers", pass: followerPass, detail: `${formatNumber(followerCount)} / minimal ${formatNumber(minimumFollowers)} followers` },
      { label: "Bio marga", pass: bioPass, optional: true, detail: bioPass ? "Bio sesuai salah satu contoh (opsional)." : "Tidak wajib. Bio boleh digunakan atau dikosongkan." }
    ];

    const passed = nicknamePass && hashtagPass && followerPass;
    renderCheckResult(latest, checks, passed, videos.length, foundTags, minimumFollowers);

    if (passed) {
      try { sessionStorage.setItem("kizoku_tiktok_passed", "1"); } catch {}
      $("#step-indicator-3").classList.add("active");
      $("#age-panel").classList.remove("hidden");
      $("#age-message").textContent = "Akun memenuhi syarat wajib. Silakan verifikasi usia untuk melanjutkan.";
      $("#age-message").className = "status-message success";
      $("#user-age").focus();
      $("#age-panel").scrollIntoView({ behavior: "smooth", block: "center" });
    } else {
      try {
        sessionStorage.removeItem("kizoku_tiktok_passed");
        sessionStorage.removeItem("kizoku_age_verified");
      } catch {}
      $("#step-indicator-3").classList.remove("active");
      $("#age-panel").classList.add("hidden");
    }
  } catch (error) {
    try {
      sessionStorage.removeItem("kizoku_tiktok_passed");
      sessionStorage.removeItem("kizoku_age_verified");
    } catch {}
    $("#check-result").innerHTML = `<div class="result-heading"><h3>Data TikTok tidak dapat diperiksa</h3><p>${escapeHtml(error.message)}</p></div><div class="result-note">Kegagalan mengambil data tidak dianggap sebagai kelulusan.</div>`;
    $("#age-panel").classList.add("hidden");
  } finally {
    checking = false;
    button.disabled = false;
    button.innerHTML = "Mulai Pengecekan <span>↗</span>";
  }
});

$("#age-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const age = Number($("#user-age").value);
  const minimumAge = Math.max(1, Number(config?.selection?.minimumAge ?? 14));
  if (!Number.isInteger(age) || age < 1 || age > 99) {
    $("#age-message").textContent = "Masukkan usia dalam angka yang valid.";
    $("#age-message").className = "status-message error";
    return;
  }
  if (age < minimumAge) {
    $("#age-message").textContent = `Maaf, usia minimal untuk bergabung adalah ${minimumAge} tahun. Kamu belum dapat melanjutkan seleksi.`;
    $("#age-message").className = "status-message error";
    return;
  }
  try {
    sessionStorage.setItem("kizoku_age_verified", "1");
  } catch {}
  $("#age-message").textContent = "Verifikasi usia berhasil. Mengarahkan ke halaman grup...";
  $("#age-message").className = "status-message success";
  window.location.assign("/grup");
});

(async function init() {
  try {
    const response = await fetch("/api/config");
    if (!response.ok) throw new Error("Konfigurasi tidak tersedia.");
    config = await response.json();
    config.requirements ||= { cn: [], bio: [], hashtags: [] };
    config.selection ||= {};
    const selectionLogo = $("#selection-brand-logo");
    if (selectionLogo) {
      selectionLogo.src = config.logo || "/assets/kizoku.png";
      selectionLogo.alt = "Logo KIZOKU";
    }
  } catch (error) {
    setMessage(error.message, "error");
    $("#username-form button").disabled = true;
  }
})();
