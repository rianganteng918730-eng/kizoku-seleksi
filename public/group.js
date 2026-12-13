const $ = (selector) => document.querySelector(selector);

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

async function loadGroupPage() {
  try {
    if (sessionStorage.getItem("kizoku_tiktok_passed") !== "1"
      || sessionStorage.getItem("kizoku_age_verified") !== "1") {
      window.location.replace("/seleksi");
      return;
    }
    const response = await fetch("/api/config");
    if (!response.ok) throw new Error("Konfigurasi grup tidak dapat dimuat.");
    const config = await response.json();
    $("#group-description").textContent = config.groupDescription || "Silakan pilih grup generasi yang tersedia.";
    const links = config.links || {};
    const items = [
      ["generation1", "Grup Generasi 1"],
      ["generation2", "Grup Generasi 2"],
      ["generation3", "Grup Generasi 3"]
    ].filter(([key]) => typeof links[key] === "string" && /^https:\/\//i.test(links[key]));

    $("#group-links").innerHTML = items.map(([key, label]) =>
      `<a class="button primary group-link" href="${escapeHtml(links[key])}" target="_blank" rel="noopener noreferrer">${label}<span>↗</span></a>`
    ).join("");
    $("#group-empty").classList.toggle("hidden", items.length > 0);
  } catch (error) {
    $("#group-description").textContent = error.message;
    $("#group-empty").classList.remove("hidden");
  }
}
loadGroupPage();
