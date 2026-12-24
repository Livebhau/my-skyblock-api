// Vercel Serverless Function (CommonJS): GET /api/cosmetics?ign=<player>
// Set FLASK_API_URL in Vercel Project Settings -> Environment Variables (or local .env)
// Example: FLASK_API_URL=https://livebhai.pythonanywhere.com

module.exports = async function handler(req, res) {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
    res.setHeader("Cache-Control", "s-maxage=5, stale-while-revalidate=15");

    if (req.method === "OPTIONS") {
        return res.status(200).end();
    }
    if (req.method !== "GET") {
        return res.status(405).json({ error: "Method not allowed" });
    }

    const flaskBase = (process.env.FLASK_API_URL || "").trim().replace(/\/+$/, "");
    if (!flaskBase) {
        return res.status(500).json({
            error: "FLASK_API_URL is not configured in Vercel Environment Variables (.env)"
        });
    }

    const rawIgn = String(req.query.ign || req.query.player || "").trim();
    const rawUuid = String(req.query.uuid || "").trim().toLowerCase().replace(/-/g, "");
    if (!rawIgn && !rawUuid) {
        return res.status(400).json({ error: "Provide ?ign=<player> or ?uuid=<uuid>" });
    }

    const targetIgnLower = rawIgn.toLowerCase();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);

    try {
        const upstream = await fetch(`${flaskBase}/api/cosmetics/all`, {
            method: "GET",
            headers: {
                "Accept": "application/json",
                "User-Agent": "LiveVA-Vercel-Preview/1.0"
            },
            signal: controller.signal
        });
        clearTimeout(timer);

        if (!upstream.ok) {
            return res.status(502).json({
                error: `Flask backend returned HTTP ${upstream.status}`
            });
        }

        const data = await upstream.json();
        const players = (data && typeof data.players === "object" && data.players) ? data.players : data;

        let bestMatch = null;
        let bestUuid = "";
        let bestUpdated = -1;

        for (const [uuidKey, entry] of Object.entries(players || {})) {
            if (!entry || typeof entry !== "object") continue;
            const entryIgn = String(entry.ign || "").trim().toLowerCase();
            const cleanUuidKey = String(uuidKey || "").toLowerCase().replace(/-/g, "");

            const matches = (targetIgnLower && entryIgn === targetIgnLower)
                || (rawUuid && cleanUuidKey === rawUuid);

            if (matches) {
                const upd = Number(entry.updatedAt || 0);
                if (bestMatch === null || upd >= bestUpdated) {
                    bestMatch = entry;
                    bestUuid = uuidKey;
                    bestUpdated = upd;
                }
            }
        }

        if (!bestMatch) {
            return res.status(200).json({
                found: false,
                ign: rawIgn,
                cosmetics: null
            });
        }

        return res.status(200).json({
            found: true,
            uuid: bestUuid,
            ign: bestMatch.ign || rawIgn,
            cosmetics: {
                ign: bestMatch.ign || rawIgn,
                sizeX: Number(bestMatch.sizeX ?? 1.0),
                sizeY: Number(bestMatch.sizeY ?? 1.0),
                sizeZ: Number(bestMatch.sizeZ ?? 1.0),
                showHalo: Boolean(bestMatch.showHalo),
                haloColor: Number(bestMatch.haloColor ?? -16718081),
                showWings: Boolean(bestMatch.showWings),
                wingsScale: Number(bestMatch.wingsScale ?? 1.0),
                badgeText: String(bestMatch.badgeText || ""),
                nameColor: String(bestMatch.nameColor || ""),
                shadowColor: String(bestMatch.shadowColor || ""),
                nameBold: Boolean(bestMatch.nameBold),
                nameItalic: Boolean(bestMatch.nameItalic),
                hideRank: Boolean(bestMatch.hideRank),
                updatedAt: Number(bestMatch.updatedAt || 0)
            }
        });
    } catch (err) {
        clearTimeout(timer);
        return res.status(502).json({
            error: "Failed to reach Flask cosmetics backend",
            detail: err && err.message ? err.message : "timeout"
        });
    }
}
