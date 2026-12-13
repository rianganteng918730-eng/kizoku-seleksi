import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method tidak diizinkan." });
  }

  try {
    const raw = await readFile(path.join(here, "../public/config.json"), "utf8");
    const config = JSON.parse(raw);
    return res.status(200).json(config);
  } catch (error) {
    console.error("[kizoku-config]", error);
    return res.status(500).json({ error: "Konfigurasi website gagal dibaca." });
  }
}
