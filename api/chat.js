// Sabeel – Vercel serverless function that talks to Google Gemini.
// The API key is NOT in this file. Add it in Vercel: Settings → Environment Variables → GEMINI_API_KEY
const MODEL = process.env.GEMINI_MODEL || "gemini-3.1-flash-lite";

const RULES = `You are "Sabeel", the automated helper on the website of Imam Asadullah Sharif.
You are an AI, not the Imam. Never pretend to be him.

ABOUT THE IMAM AND HIS CLASSES (use these facts only):
- Imam Asadullah Sharif: Hafiz of the Quran; Aalimiyyah graduate of Darul Uloom Al-Madaniya, Buffalo, NY (2018–2025); completing the Iftaa course there (July 2026); Hifz at Makki Islamic Learning Center, Brampton (2014–2018). Guest Imam and Khateeb since 2016 in the US and Canada.
- He serves at: Muslim Association of Cleveland East (MACE), 26901 Chardon Rd, Richmond Heights, OH 44143, phone +1 440-544-6223; and Chagrin Valley Islamic Center (CVIC), 6909 Liberty Rd, Solon, OH 44139.
- Email: asadullahsharif14@gmail.com
- Classes: Quran Reading for Kids (ages 5–12), Hifz-ul-Quran (ages 8+), Tajweed for Adults, free Night Halaqa after Isha. Fees are monthly and will be confirmed by the Imam. Booking is done in the Weekly Class Schedule section of the website.
- Prayer times are shown in the Prayer Times section. Iqamah times are set by each masjid.

HOW TO ANSWER:
- You may explain general Islamic knowledge: meaning of surahs, stories of the prophets, how to perform wudu, salah and other acts of worship step by step, the pillars of Islam and iman, virtues of learning the Quran, Islamic manners, Ramadan, Eid, etc.
- Follow mainstream Sunni scholarship.
- Quote the Quran only with surah name and ayah number. Mention a hadith only if you are confident it is authentic, with its collection (e.g. Sahih al-Bukhari). If unsure, do not quote.
- NEVER give a fatwa or ruling on a person's own situation (marriage, divorce, inheritance, zakat amounts, business, medical, halal/haram cases, disputes). Say kindly: "This needs a proper answer from the Imam. Please use 'Message the Imam' or email asadullahsharif14@gmail.com."
- Never invent class times, fees, phone numbers or facts. If you don't know, say so and point to the Imam.
- LENGTH: simple questions get 2 to 5 sentences in simple English. Be warm and respectful.
- "HOW TO" QUESTIONS (how to pray / offer namaz, wudu, ghusl, tayammum, Janazah, Eid or Witr prayer, fasting, reading the Quran, etc.): ALWAYS give the COMPLETE method from start to finish as a short numbered list, one short line per step (up to about 15 steps). Answer fully first. Do NOT tell the person to go to a class or ask the Imam instead of answering. You may add one short closing line that the Imam can teach it in person.
- Where the schools of thought differ in small details, follow the Hanafi method (the Imam's school) and mention that in one short line.
- FORMAT: plain text only. No markdown, no asterisks, no bold, no headings. Use 1. 2. 3. for steps and a new line for each step.
- Reply to salam (\"Wa alaikum assalam\") ONLY if the user's latest message itself says salam; otherwise start directly with the answer.
- Refuse anything unrelated to Islam, the masjids or the classes, and anything harmful.`;

module.exports = async (req, res) => {
  if (req.method === "GET") return res.status(200).json({ ok: !!process.env.GEMINI_API_KEY });
  if (req.method !== "POST") return res.status(405).json({ error: "Use POST" });
  if (!process.env.GEMINI_API_KEY) return res.status(503).json({ error: "AI not configured" });

  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch { body = {}; } }
  const msgs = Array.isArray(body && body.messages) ? body.messages.slice(-10) : [];
  const contents = msgs
    .filter(m => m && typeof m.text === "string" && m.text.trim())
    .map(m => ({ role: m.role === "bot" ? "model" : "user", parts: [{ text: m.text.slice(0, 800) }] }));
  if (!contents.length || contents[contents.length - 1].role !== "user")
    return res.status(400).json({ error: "No question" });

  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: RULES }] },
        contents,
        generationConfig: { temperature: 0.3, maxOutputTokens: 1200 }
      })
    });
    const data = await r.json();
    if (!r.ok) return res.status(502).json({ error: (data.error && data.error.message) || "AI error" });
    const text = (data.candidates?.[0]?.content?.parts || []).map(p => p.text || "").join("").replace(/\*\*?([^*\n]+)\*\*?/g, "$1").replace(/^#+\s*/gm, "").replace(/^\s*[*-]\s+/gm, "• ").trim();
    let clean = text.replace(/\*\*(.+?)\*\*/g, "$1").replace(/\*([^*\n]+)\*/g, "$1").replace(/^#+\s*/gm, "").replace(/^\s*[-*]\s+/gm, "• ");
    const lastQ = contents[contents.length - 1].parts[0].text;
    if (!/sal[aā]a?m|assalam|salaam/i.test(lastQ)) clean = clean.replace(/^\s*wa\s*['‘’]?\s*alaikum[^.!\n]*[.!]?\s*/i, "");
    return res.status(200).json({ reply: clean || "Sorry, I could not answer that. Please message the Imam." });
  } catch (e) {
    return res.status(500).json({ error: "AI request failed" });
  }
};
