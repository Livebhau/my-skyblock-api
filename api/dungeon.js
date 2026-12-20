const cache = new Map();

// Catacombs XP se Level nikalne ke liye helper (agar API raw XP de)
const CATA_XP = [
    50, 125, 235, 395, 625, 955, 1425, 2095, 3045, 4385,
    6275, 8940, 12700, 17960, 25340, 35640, 50040, 70040, 97640, 135640,
    188140, 259640, 356640, 488640, 668640, 911640, 1239640, 1684640, 2284640, 3084640,
    4149640, 5559640, 7459640, 9959640, 13259640, 17559640, 23159640, 30359640, 39559640, 51559640,
    66559640, 85559640, 109559640, 139559640, 177559640, 225559640, 285559640, 360559640, 453559640, 569809640
];

function getCataLevel(xp = 0) {
    let level = 0;
    for (let i = 0; i < CATA_XP.length; i++) {
        if (xp >= CATA_XP[i]) level = i + 1;
        else break;
    }
    return level;
}

module.exports = async (req, res) => {
    const playerName = req.query.name;
    if (!playerName) return res.status(400).json({ error: "Username missing!" });

    const cacheKey = playerName.toLowerCase() + "_dungeons";
    if (cache.has(cacheKey) && (Date.now() - cache.get(cacheKey).timestamp < 300000)) {
        return res.status(200).json(cache.get(cacheKey).data);
    }

    try {
        // 1. Username se UUID nikalo (Mojang API)
        const mojangRes = await fetch(`https://api.mojang.com/users/profiles/minecraft/${encodeURIComponent(playerName)}`);
        if (!mojangRes.ok) return res.status(404).json({ error: "Player not found!" });
        const { id: uuid, name: exactName } = await mojangRes.json();

        // 2. Vercel ENV variable se Elite API call karo
        // ENV mein set karo: ELITE_API_URL = https://api.eliteskyblock.com/profile
        const apiUrl = `${process.env.ELITE_API_URL}/${uuid}/selected`;
        const eliteRes = await fetch(apiUrl, {
            headers: { "User-Agent": "SkyblockStatsApp/1.0" }
        });

        if (!eliteRes.ok) return res.status(eliteRes.status).json({ error: "Active profile not found!" });
        const data = await eliteRes.json();

        // 3. Dungeons data extract karo
        const d = data?.dungeons || data?.unparsed?.dungeons || {};
        const cataExp = d?.dungeon_types?.catacombs?.experience || 0;

        const result = {
            username: exactName || playerName,
            catacombsLevel: getCataLevel(cataExp),
            selectedClass: d?.selected_dungeon_class || "None",
            secretsFound: d?.secrets || 0,
            f7Clears: d?.dungeon_types?.catacombs?.tier_completions?.["7"] || 0,
            m7Clears: d?.dungeon_types?.master_catacombs?.tier_completions?.["7"] || 0
        };

        cache.set(cacheKey, { data: result, timestamp: Date.now() });
        res.status(200).json(result);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};
