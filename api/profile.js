import { scrapeTikTok, ScrapeError } from "../lib/tiktok-scraper.js";

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method tidak diizinkan." });
  }

  const username = String(req.query?.username || "").trim();
  if (!username) return res.status(400).json({ error: "Masukkan username TikTok." });

  try {
    const data = await scrapeTikTok(username);
    return res.status(200).json(data);
  } catch (error) {
    console.error("[kizoku-tiktok]", error);
    const status = error instanceof ScrapeError ? error.status : 502;
    return res.status(status).json({
      error: error instanceof ScrapeError
        ? error.message
        : "Tidak dapat mengambil data TikTok. Silakan coba kembali."
    });
  }
}
