const $ = (selector) => document.querySelector(selector);
let admins = [];
let activeAdmin = 0;

async function loadConfig() {
  try {
    const response = await fetch("/api/config");
    if (!response.ok) throw new Error("config");
    const config = await response.json();
    $("#tagline").textContent = config.tagline || "";
    $("#introduction").textContent = config.introduction || "";
    const logoSource = config.logo || "/assets/kizoku.png";
    const logo = $("#clan-logo");
    const brandLogo = $("#brand-logo");
    const aboutLogo = $("#about-logo");
    [logo, brandLogo, aboutLogo].forEach((image) => {
      if (!image) return;
      image.alt = "Logo KIZOKU";
      image.src = logoSource;
      if (image === logo) {
        const fallback = $(".logo-fallback");
        if (fallback) fallback.style.display = "none";
        image.style.display = "block";
        image.addEventListener("error", () => {
          image.style.display = "none";
          if (fallback) fallback.style.display = "grid";
        }, { once: true });
        image.addEventListener("load", () => {
          image.style.display = "block";
          if (fallback) fallback.style.display = "none";
        }, { once: true });
      }
    });
    admins = Array.isArray(config.admins) ? config.admins : [];
    renderAdmins();
  } catch (error) {
    console.error("[kizoku-home]", error);
  }
}

function renderAdmins() {
  const container = $("#admin-carousel");
  const dots = $("#carousel-dots");
  if (!admins.length) {
    container.innerHTML = '<p class="muted">Informasi admin belum ditambahkan.</p>';
    return;
  }
  const isMobile = window.matchMedia("(max-width: 700px)").matches;
  const visible = isMobile ? [admins[activeAdmin]] : admins;
  container.innerHTML = visible.map((admin, index) => {
    const realIndex = isMobile ? activeAdmin : index;
    const initials = String(admin.name || "K").slice(0, 1).toUpperCase();
    const image = admin.image
      ? `<img src="${escapeHtml(admin.image)}" alt="${escapeHtml(admin.name || "Admin")}" onerror="this.remove()">`
      : "";
    return `<article class="admin-card ${realIndex === activeAdmin ? "active" : ""}">
      <div class="admin-image">${image}<span>${escapeHtml(initials)}</span></div>
      <div class="admin-info"><span class="admin-role">${escapeHtml(admin.role || "Admin")}</span>
      <h3>${escapeHtml(admin.name || "Admin KIZOKU")}</h3><p>${escapeHtml(admin.description || "")}</p></div>
    </article>`;
  }).join("");
  dots.innerHTML = admins.map((_, index) =>
    `<button class="${index === activeAdmin ? "active" : ""}" data-index="${index}" aria-label="Tampilkan admin ${index + 1}"></button>`
  ).join("");
  dots.querySelectorAll("button").forEach((button) => button.addEventListener("click", () => {
    activeAdmin = Number(button.dataset.index);
    renderAdmins();
  }));
  container.querySelectorAll(".admin-image img").forEach((img) => {
    img.addEventListener("load", () => { img.nextElementSibling.style.display = "none"; });
  });
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function moveAdmin(direction) {
  if (!admins.length) return;
  activeAdmin = (activeAdmin + direction + admins.length) % admins.length;
  renderAdmins();
}
$("#prev-admin").addEventListener("click", () => moveAdmin(-1));
$("#next-admin").addEventListener("click", () => moveAdmin(1));
window.addEventListener("resize", renderAdmins);
loadConfig();


const menuToggle = document.querySelector("#menu-toggle");
const menuDropdown = document.querySelector("#menu-dropdown");
if (menuToggle && menuDropdown) {
  menuToggle.addEventListener("click", () => {
    const opened = menuDropdown.classList.toggle("open");
    menuToggle.setAttribute("aria-expanded", String(opened));
    menuToggle.setAttribute("aria-label", opened ? "Tutup menu" : "Buka menu");
  });
  menuDropdown.querySelectorAll("a").forEach((link) => link.addEventListener("click", () => {
    menuDropdown.classList.remove("open");
    menuToggle.setAttribute("aria-expanded", "false");
  }));
  document.addEventListener("click", (event) => {
    if (!event.target.closest(".menu-wrap")) {
      menuDropdown.classList.remove("open");
      menuToggle.setAttribute("aria-expanded", "false");
    }
  });
                            }
