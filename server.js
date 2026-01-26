import express from "express";

const app = express();
app.use(express.json());

// ===== CORS (Local testing) =====
app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*"); // later restrict
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  res.setHeader("Access-Control-Allow-Methods", "POST,OPTIONS,GET");
  if (req.method === "OPTIONS") return res.status(200).end();
  next();
});

// ===== CREDO SANDBOX SETTINGS =====
// ✅ As per your Credo PDF:
// POST https://api.credodemo.com/transaction/initialize
// Header: Authorization: 0PUBxxxx (Publishable Key)  <-- NO "Bearer"
const CREDO_PUBLISHABLE_KEY = "0PUB0629zabkUVDb5rpdM1nGo43F7yOy";
const CREDO_INIT_URL = "https://api.credodemo.com/transaction/initialize";

// ===== Helpers =====
async function safeReadJson(response) {
  const raw = await response.text();
  let parsed = null;
  try {
    parsed = raw ? JSON.parse(raw) : null;
  } catch {
    parsed = { parseError: "Response not JSON", raw };
  }
  return { raw, parsed };
}

// ===== Health Routes =====
app.get("/", (req, res) => res.send("LSPPA Backend ✅"));
app.get("/health", (req, res) => res.json({ ok: true, time: Date.now() }));
app.get("/whoami", (req, res) =>
  res.json({ name: "LSPPA BACKEND", time: Date.now() })
);

// ===== Main Init Payment Endpoint =====
app.post("/init-payment", async (req, res) => {
  try {
    const { amount, reference, email, payer } = req.body;

    // Basic validation
    if (!amount || !reference || !email) {
      return res.status(400).json({
        error: "Missing required fields: amount, reference, email",
      });
    }

    if (
      !payer?.companyName ||
      !payer?.companyAddress ||
      !payer?.payerId ||
      !payer?.revenueCode
    ) {
      return res.status(400).json({
        error:
          "Missing payer details: companyName, companyAddress, payerId, revenueCode",
      });
    }

    // Build Credo payload
    const payload = {
      amount, // kobo
      email,
      currency: "NGN",
      reference,
      callbackUrl: "http://localhost:5500/callback.html",
      metadata: payer,
    };

    // Call Credo initialize (per PDF)
    const r = await fetch(CREDO_INIT_URL, {
      method: "POST",
      headers: {
        Authorization: CREDO_PUBLISHABLE_KEY, // ✅ EXACTLY like the PDF
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    const { raw, parsed } = await safeReadJson(r);

    console.log("CREDO KEY (first 8):", CREDO_PUBLISHABLE_KEY.slice(0, 8));
    console.log("===== CREDO INIT RESPONSE =====");
    console.log("HTTP:", r.status);
    console.log("RAW:", raw);
    console.log("PARSED:", parsed);

    const authUrl = parsed?.data?.authorizationUrl;

    if (authUrl) {
      return res.json({
        authorizationUrl: authUrl,
        reference,
      });
    }

    return res.status(400).json({
      error: "Credo initialization failed",
      status: r.status,
      credoResponse: parsed,
    });
  } catch (err) {
    console.error("SERVER ERROR:", err);
    return res.status(500).json({
      error: "Internal Server Error",
      message: err.message,
    });
  }
});

// ===== Start Server =====
app.listen(3000, () => {
  console.log("✅ Backend running on http://localhost:3000");
});

