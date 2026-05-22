const express = require("express");
const puppeteer = require("puppeteer");
const cors = require("cors");
const multer = require("multer");
const fs = require("fs");
const Reader = require("adbkit-apkreader");

const app = express();
app.use(cors());
app.use(express.json());

const upload = multer({ dest: "uploads/" });

function getBaseDomain(url) {
    try {
        const hostname = new URL(url).hostname;
        const parts = hostname.split('.');
        if (parts.length > 2) return parts.slice(-2).join('.');
        return hostname;
    } catch {
        return "invalid-url";
    }
}

const trackers = [
    "google-analytics.com", "googletagmanager.com", "doubleclick.net",
    "facebook.com", "connect.facebook.net", "cdn.jsdelivr.net", "clarity.ms"
];

function isTracker(domain) {
    return trackers.some(t => domain.includes(t));
}

function decodeBase64(data) {
    if (!data || typeof data !== 'string') return null;
    try {
        const cleanData = data.replace(/^(data|payload|json)=/, "");
        if (cleanData.length > 20 && /^[A-Za-z0-9+/=_ -]+$/.test(cleanData)) {
            const decoded = Buffer.from(cleanData, 'base64').toString('utf-8');
            if (/[\x20-\x7E]/.test(decoded) && (decoded.includes("{") || decoded.includes("="))) return decoded;
        }
        return null;
    } catch { return null; }
}

function extractSensitiveInfo(data) {
    if (!data || typeof data !== 'string') return [];
    let found = [];
    const lowerData = data.toLowerCase();

    const emailRegex = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
    const emails = data.match(emailRegex);
    if (emails) {
        const filtered = emails.filter(e => !/\.(png|jpg|jpeg|gif|svg|webp|js|css|json)$/i.test(e));
        if (filtered.length > 0) found.push("Email");
    }

    const numbers = data.match(/\b\d{10}\b/g);
    if (numbers) found.push("Phone");

    if (lowerData.includes("password") || lowerData.includes("passwd")) found.push("Password");
    if (lowerData.includes("bearer ") || lowerData.includes("access_token")) found.push("Token");
    if (lowerData.includes("\"lat\":") || lowerData.includes("latitude")) found.push("Location");

    return [...new Set(found)];
}

app.post("/analyze", async (req, res) => {
    const { url } = req.body;
    if (!url || !url.startsWith("http")) return res.status(400).json({ error: "Invalid URL. Must include http/https." });

    const primaryDomain = getBaseDomain(url);
    let browser;

    try {
        console.log(`\n> Booting browser for: ${url}`);

        browser = await puppeteer.launch({
            headless: "new",
            args: [
                '--no-sandbox',
                '--disable-setuid-sandbox',
                '--disable-dev-shm-usage',
                '--disable-gpu'
            ]
        });

        let context;
        try {
            context = await browser.createBrowserContext();
        } catch {
            context = await browser.createIncognitoBrowserContext();
        }

        const page = await context.newPage();
        await page.setUserAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36");

        let requests = [];
        let trackerCount = 0;
        let hasThirdPartyLeak = false;

        const domainRequestCount = {};

        page.on("request", (request) => {
            try {
                const reqUrl = request.url();
                const reqDomain = getBaseDomain(reqUrl);
                const method = request.method();

                let postData = "";
                try { postData = request.postData() || ""; } catch { postData = ""; }

                const tracker = isTracker(reqDomain);
                if (tracker) trackerCount++;

                const decoded = decodeBase64(postData);
                const trafficBlob = `${reqUrl}${JSON.stringify(request.headers())}${postData}${decoded || ""}`;
                const detectedInfo = extractSensitiveInfo(trafficBlob);

                if (postData || tracker || detectedInfo.length > 0) {
                    const isFirstParty = reqDomain === primaryDomain;

                    let reqPath = "";
                    try {
                        reqPath = new URL(reqUrl).pathname.substring(0, 50);
                    } catch { reqPath = "/"; }

                    domainRequestCount[reqDomain] = (domainRequestCount[reqDomain] || 0) + 1;
                    const reqIndex = domainRequestCount[reqDomain];
                    let humanReadableAction = "";

                    if (detectedInfo.length > 0) {
                        const dataTypes = detectedInfo.join(", ");
                        if (isFirstParty) {
                            humanReadableAction = `[${method}] Sent ${dataTypes} to its own server at ${reqDomain}${reqPath}. This is normal functional behavior.`;
                        } else {
                            hasThirdPartyLeak = true;
                            humanReadableAction = `🚨 LEAK [${method}]: Sent ${dataTypes} to external third-party ${reqDomain}${reqPath}!`;
                        }
                    } else if (tracker) {
                        humanReadableAction = `[Tracker #${reqIndex}] ${reqDomain} pinged via ${method} at path "${reqPath}" to log your browsing activity.`;
                    } else {
                        humanReadableAction = `[${method} #${reqIndex}] Standard request sent to ${reqDomain}${reqPath}.`;
                    }

                    requests.push({
                        domain: reqDomain,
                        path: reqPath,
                        method,
                        tracker,
                        sensitive: detectedInfo.length > 0,
                        isFirstParty,
                        detectedInfo,
                        explanation: humanReadableAction,
                        snippet: postData ? postData.substring(0, 150) + (postData.length > 150 ? "..." : "") : "No payload"
                    });
                }
            } catch (err) {
                console.warn("Request handler error:", err.message);
            }
        });

        // ✅ EXPO FIX #2: Graceful timeout handling for heavy websites
        try {
            await page.goto(url, { waitUntil: "domcontentloaded", timeout: 25000 });
        } catch (navErr) {
            console.log(`> Note: Page took too long, but we captured the traffic. Proceeding...`);
        }

        console.log("> Analyzing background traffic for 15 seconds...");
        await new Promise(r => setTimeout(r, 15000));

        let trackerImpact = Math.min(trackerCount * 2, 30);
        let leakImpact = hasThirdPartyLeak ? 70 : 0;
        let score = Math.min(trackerImpact + leakImpact, 100);

        let risk = "LOW";
        let dynamicSummary = "Safe site. No abnormal data tracking detected.";

        if (score >= 75) {
            risk = "HIGH";
            dynamicSummary = "CRITICAL RISK: This site is taking your sensitive data and sending it to external, third-party domains.";
        } else if (score >= 30) {
            risk = "MEDIUM";
            dynamicSummary = "MODERATE RISK: Your data is safe, but this site uses a high amount of background trackers to monitor your activity.";
        } else if (trackerCount > 0) {
            dynamicSummary = "LOW RISK: Minimal tracking detected. Any data submitted stayed securely on the primary domain.";
        }

        console.log(`> Done. Score: ${score}, Risk: ${risk}, Requests: ${requests.length}`);
        res.json({ risk, score, trackerCount, requests, dynamicSummary });

    } catch (err) {
        console.error("\n❌ FATAL PUPPETEER ERROR:", err.message, "\n");
        res.status(500).json({ error: err.message });
    } finally {
        if (browser) await browser.close();
    }
});

app.post("/analyze-apk", upload.single("apk"), async (req, res) => {
    if (!req.file) return res.status(400).json({ error: "No file uploaded" });
    const filePath = req.file.path;

    const DANGEROUS = [
        "READ_SMS", "SEND_SMS", "RECEIVE_SMS", "READ_CONTACTS", "WRITE_CONTACTS",
        "ACCESS_FINE_LOCATION", "ACCESS_COARSE_LOCATION", "RECORD_AUDIO", "CAMERA",
        "READ_CALL_LOG", "WRITE_CALL_LOG", "READ_EXTERNAL_STORAGE", "WRITE_EXTERNAL_STORAGE"
    ];

    const HIGH_RISK_COMBOS = [
        ["READ_SMS", "INTERNET"], ["READ_CONTACTS", "INTERNET"],
        ["ACCESS_FINE_LOCATION", "INTERNET"], ["RECORD_AUDIO", "INTERNET"]
    ];

    try {
        const reader = await Reader.open(filePath);
        const manifest = await reader.readManifest();

        const permissions = (manifest.usesPermissions || []).map(p => {
            const parts = p.name.split('.');
            return parts[parts.length - 1];
        });

        let dangerousFound = permissions.filter(p => DANGEROUS.includes(p));
        let normalFound = permissions.filter(p => !DANGEROUS.includes(p));

        let comboFindings = [];
        HIGH_RISK_COMBOS.forEach(combo => {
            if (combo.every(p => permissions.includes(p))) {
                comboFindings.push(combo.join(" + "));
            }
        });

        let score = 0;
        score += permissions.length * 1.5;
        score += dangerousFound.length * 15;
        score += comboFindings.length * 25;
        score = Math.min(score, 100);

        let risk = "LOW";
        if (score >= 75) risk = "HIGH";
        else if (score >= 35) risk = "MEDIUM";

        let dynamicSummary = "";
        if (comboFindings.length > 0) {
            dynamicSummary = `🚨 CRITICAL: Suspicious behavior detected (${comboFindings.join(", ")}). This app can collect sensitive data and transmit it externally.`;
        } else if (dangerousFound.length > 0) {
            dynamicSummary = `⚠️ WARNING: App requests sensitive permissions (${dangerousFound.join(", ")}). Review before installing.`;
        } else {
            dynamicSummary = `✅ SAFE: Only standard permissions detected. No major privacy risks found.`;
        }

        res.json({
            type: "APK", permissions, dangerousPermissions: dangerousFound,
            normalPermissions: normalFound, suspiciousCombos: comboFindings,
            risk, score, dynamicSummary
        });

    } catch (err) {
        console.error("APK ERROR:", err.message);
        res.status(500).json({ error: "Failed to analyze APK." });
    } finally {
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    }
});

app.listen(5000, () => console.log("✅ Server active on Port 5000"));