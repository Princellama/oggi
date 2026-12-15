// In-memory stand-in for medicare.js (OGGI_DEMO=1). Same interface, sample rows.
const iso = (add) => { const d = new Date(); d.setUTCDate(d.getUTCDate() + add); return d.toISOString().slice(0, 10); };
const at = (add, h) => `${iso(add)}T${String(h).padStart(2, "0")}:00:00.000-10:00`;
let n = 0;
const id = () => "demo-" + (++n);

const state = {
  pulse: [
    { headline: "HMSA closes two Akamai Advantage plans at year end", date: iso(-17), scope: "Hawaii", carriers: ["HMSA"], kind: "Exit / closure",
      summary: "HMSA is ending its Complete Plus and Standard Plus Medicare Advantage plans on Dec 31. About 16,000 members will be disenrolled and need to choose new coverage.",
      why: "The biggest pool of people who must make a choice this AEP. Many are long-time HMSA members who have never compared plans.",
      action: "Make an educational post on what disenrolled members can do, and ask provider offices how many of their patients are affected.",
      link: "https://www.staradvertiser.com/2026/10/04/hawaii-news/hmsa-revamping-medicare-advantage-plans/", source: "Star-Advertiser", status: "New", contentIdea: true },
    { headline: "Humana to exit plans covering about 600,000 members in 2027", date: iso(-60), scope: "National", carriers: ["Humana"], kind: "Exit / closure",
      summary: "Humana is pulling out of Medicare Advantage plans that cover roughly 600,000 members next year, mostly lower-star plans, as it chases margin.",
      why: "Supports the read that members are leaving Humana. Which Hawaii plans are affected is not confirmed yet.",
      action: "Check the Humana broker portal for Hawaii plan terminations and list affected clients in the book.",
      link: "https://www.beckershospitalreview.com/finance/humana-to-exit-medicare-advantage-plans-covering-600000-members-in-2027/", source: "Becker's", status: "Read", contentIdea: false },
    { headline: "CMS: Hawaii has 46 Medicare Advantage plans for 2027, up from 44", date: iso(-25), scope: "Hawaii", carriers: ["CMS"], kind: "Rates & costs",
      summary: "CMS's Hawaii fact sheet puts the average MA premium flat at about $53 a month, with two more plans on offer than this year.",
      why: "More choice and flat premiums: a calm headline that sits beside the HMSA closures.",
      action: "", link: "https://www.thegardenisland.com/?p=425699", source: "The Garden Island", status: "New", contentIdea: true },
  ].map((r) => ({ id: id(), url: null, carriers: [], ...r })),
  campaigns: [
    { name: "Devoted kiosk - Salt Lake #9955 (AEP 2027)", channel: "Kiosk", carriers: ["Devoted"], start: "2026-09-15", cost: 0, pieces: null, leads: 9, appointments: 3, enrollments: 1, countedOn: iso(-2), status: "Running", match: "kiosk-salt-lake, Salt Lake #9955", tracking: "GHL source on every kiosk contact" },
    { name: "Devoted kiosk - Kalihi #9653 (AEP 2027)", channel: "Kiosk", carriers: ["Devoted"], start: "2026-09-15", cost: 0, leads: 4, appointments: 1, enrollments: 0, countedOn: iso(-2), status: "Running", match: "kiosk-kalihi, Kalihi #9653", tracking: "GHL source on every kiosk contact" },
    { name: "Devoted community letter (fall 2026)", channel: "Mailer", carriers: ["Devoted"], start: "2026-10-01", cost: 640, pieces: 800, leads: 3, appointments: 1, enrollments: null, countedOn: iso(-2), status: "Running", match: "mailer, letter", tracking: "Ask how they heard; tag mailer-devoted in GHL" },
  ].map((r) => ({ id: id(), url: null, end: null, notes: "", ...r })),
  content: [
    { title: "At the Salt Lake table", kind: "In the field", photos: 1, thumbs: 1, brief: "Me at the Devoted table, Salt Lake, Wednesday morning.",
      ig: "Wednesday mornings you'll find me at the Salt Lake store, answering Medicare questions over a cup of coffee. No appointment, no pressure. Stop by and say hi.",
      fb: "Every Wednesday and Thursday this AEP I'm at the Salt Lake store from 8 to 11. If your plan is changing next year or you just want someone to explain your options, come by the table.",
      summary: "Eric's weekly kiosk hours at Salt Lake during AEP.", cta: "Stop by Wednesdays and Thursdays, 8–11, or call (808) 256-6736.",
      disclaimer: "We do not offer every plan available in your area. Currently we represent 3 organizations which offer 26 products in your area. Please contact Medicare.gov or 1-800-MEDICARE to get information on all of your options.",
      compliance: "Educational - no plan named", status: "Ready", postDate: null },
    { title: "If your HMSA plan is ending", kind: "Educational", photos: 0, thumbs: 0, brief: "Explain what members of the closing HMSA plans can do. No plan names.", status: "Requested" },
  ].map((r) => ({ id: id(), url: null, ig: "", fb: "", summary: "", cta: "", disclaimer: "", compliance: null, materialId: "", postDate: null, campaign: null, created: new Date().toISOString(), ...r })),
  partners: [
    { name: "Kalihi family clinic", channel: "Providers", type: "Organization", phase: "3 Working", contact: "Front desk manager", networks: ["HMSA", "UHC"], disruption: "HMSA plan closing", nextStep: "Drop off the AEP schedule card for the front desk", lastContact: iso(-12), leads: 2 },
    { name: "Care home network (Waipahu)", channel: "Providers", type: "Organization", phase: "2 Layout strategy", contact: "Owner", networks: ["Humana", "Devoted"], disruption: "Humana changes", nextStep: "Ask which residents are on Humana plans", lastContact: iso(-30), leads: 0 },
    { name: "Filipino Chamber of Commerce", channel: "Employers / Organizations", type: "Organization", phase: "4 Producing", contact: "", networks: [], disruption: null, nextStep: "", lastContact: iso(-45), leads: 6 },
  ].map((r) => ({ id: id(), url: null, phone: null, email: null, notes: "", ...r })),
  field: [
    { name: "Kiosk - Salt Lake #9955", start: at(0, 8), end: at(0, 11), kind: "Kiosk", site: "Salt Lake #9955", address: "848 Ala Lilikoi St", carrier: "Devoted" },
    { name: "Kiosk - Salt Lake #9955", start: at(1, 8), end: at(1, 11), kind: "Kiosk", site: "Salt Lake #9955", address: "848 Ala Lilikoi St", carrier: "Devoted" },
    { name: "Kiosk - Kalihi #9653", start: at(2, 8), end: at(2, 11), kind: "Kiosk", site: "Kalihi #9653", address: "1620 N School St", carrier: "Devoted" },
  ].map((r) => ({ id: id(), peopleMet: null, notes: "", campaign: null, ...r })),
};

state.portals = [
  { name: "UHC Jarvis", carrier: "UHC", what: "UHC's agent portal: certifications, Ready to Sell, JarvisEnroll, commissions.", kinds: ["Certification", "Quote & enroll", "Commissions"], website: "https://www.uhcjarvis.com", rts: "Action needed", lastChecked: iso(0), notes: "Not showing as appointed in Sunfire. Check Learning Lab." },
  { name: "Sircon (Vertafore)", carrier: "Industry", what: "Contracting and appointment paperwork.", kinds: ["Contracting & appointments"], website: "https://www.sircon.com", emailsTo: "eric@barayugacpa.com", rts: "n/a", lastChecked: iso(0), notes: "Hawaii license active to 31 Jan 2027." },
  { name: "Sunfire", carrier: "IFG", what: "Quote and enroll across carriers. Login through IFG.", kinds: ["Quote & enroll"], rts: "n/a", lastChecked: iso(0) },
  { name: "Humana Vantage / MarketPoint", carrier: "Humana", what: "Recertification, Ready to Sell, commissions.", kinds: ["Certification", "Training", "Commissions"], emailsTo: "48sigma@gmail.com", rts: "Pending", notes: "Recert done 29 Jul 2026." },
  { name: "Devoted agent portal", carrier: "Devoted", what: "Ready to Sell, member lookups, materials.", kinds: ["Certification", "Book of business"], website: "https://agent.devoted.com", login: "48sigma@gmail.com", hint: "Google Password Manager", rts: "Ready to sell" },
  { name: "AHIP", carrier: "Industry", what: "Annual AHIP Medicare + FWA training.", kinds: ["Certification", "Training"], website: "https://www.ahipmedicaretraining.com", rts: "n/a" },
].map((r) => ({ id: id(), url: null, kinds: [], website: null, login: "", hint: "", emailsTo: null, lastChecked: null, support: "", notes: "", ...r }));

state.log = [
  { summary: "Met at Romeo Valdez's: on Med-QUEST through Kaiser, no Medicare yet. Emailed her the Med-QUEST number on the spot.", when: at(-1, 11), kind: "Prospect met", personName: "Cristobal, Remedios", who: "Remedios Cristobal", tags: ["AEP 2027", "MedQUEST", "Plaud", "Follow-up owed"], source: "Plaud", ghl: "In GHL", ghlContact: "rqv5hwjWs5uQHIcIuNRu",
    details: "Notion People: Encounters (meeting, 25 Oct). QuickAction: email her the UHC dual plan benefits, due 28 Oct.\nGHL: nothing new this time (contact created 25 Oct)." },
  { summary: "Parents on the UHC dual plan; gave her the Devoted C-SNP information for her father.", when: at(-3, 12), kind: "Prospect met", who: "Joanne (Longs Drugs, Kam)", tags: ["Kiosk", "Devoted", "Plaud"], source: "Plaud", ghl: "Not in GHL", details: "Notion: Encounter and a follow-up QuickAction. First name only, so no People row." },
  { summary: "Asked what changes for Humana members next year.", when: at(-2, 9), kind: "Email", who: "Onoye", tags: ["Humana"], source: "Email", ghl: null, gmail: "https://mail.google.com/mail/u/0/#inbox" },
  { summary: "Kiosk review of his Devoted plan for 2027; staying put.", when: at(0, 9), kind: "Client review", personName: "Baqui Jr., Steven", tags: ["Kiosk", "Devoted", "AEP 2027"], source: "Kiosk dictation", ghl: "In Outbox", details: "Notion People: Last contact, AEP 2027 = Staying put.\nOutbox: GHL owed the stage change." },
].map((r) => ({ id: id(), url: null, person: null, personUrl: null, notionUrl: null, gmail: null, ghlContact: "", details: "", ...r }));

// Sample call list (invented people). The real list is written by Claude into Medicare Calls.
state.calls = [
  { name: "Mele Kahananui", band: "You promised", tag: "T65 · referral", phone: "808-555-0142", email: "mele@example.com", address: "1200 Example St, Honolulu HI 96817", mbiOn: "Notion",
    why: "Her Part B started this month with no plan behind it. You offered to go over two PPOs her doctor takes.", say: "“Your Part B is active now. Would you like to set a time to look at the two plans we talked about?”", ready: "Her doctor's network status, a fresh SOA.", outcome: "Booked appointment", recording: true, verified: true, disclaimer: true, soa: true, nextStep: "Plan review at the Salt Lake table", nextDate: iso(3), notes: "Prefers mornings. Asked about dental." },
  { name: "Ben Agcaoili", band: "You promised", tag: "UHC · Kalihi kiosk", phone: "808-555-0177", email: "", address: "Honolulu (city only)", mbiOn: "",
    type: "Gentle", scriptBy: "Claude", missing: "email, dentist's name",
    context: "Carrier: UHC\nConcerns: dental\nPersonal: walks his dog every morning\nMet: Longs Kalihi, Devoted table",
    script: "OPEN\n“Hi, is this Ben? Aloha Ben, this is Eric Barayuga, a licensed Medicare agent. We met at the Longs in Kalihi. How's your dog doing? Did I catch you at an okay time?”\n\nBRIDGE\n“I owe you the dental information we talked about. I'm not calling to sign you up for anything today.”\n\nASK\n“Which dentist do you see? Is there any work coming up next year?”\n\nCLOSE\n“Would it help to sit down for 30 minutes and look at what you have against the options I can offer? Tuesday morning or Thursday afternoon?”",
    voicemail: "Hi Ben, this is Eric Barayuga, a licensed Medicare agent. We met at the Longs in Kalihi. I'm following up on your dental question like I promised. Call or text me at [your number]. Mahalo.",
    why: "You promised his 2027 options with dental by last week.", say: "“I owe you the 2027 options with dental. Do you have a few minutes, or shall we set a time?”", ready: "The dental options and his dentist's network status." },
  { name: "Lani Fujimoto", band: "Waiting on them", tag: "Humana PPO", phone: "808-555-0119", email: "lani@example.com", address: "", mbiOn: "GHL",
    why: "You asked for her new doctor's name five days ago.", say: "“Did you get your new doctor's name? I'll check the network before anything changes.”", ready: "The provider search open." },
  { name: "Rogelio Tabura", setting: "In person", band: "Lead", tag: "A+B only · Kalihi", phone: "808-555-0163", email: "", address: "77 Example Ave, Wahiawa", mbiOn: "",
    presentation: JSON.stringify({ v: 1, title: "Rogelio's Medicare review", sections: [
      { id: "welcome", t: "Welcome", lead: "Today we look at what matters to you, then the plans side by side. You decide; I explain.", points: [{ k: "plan", t: "What's important to you" }, { k: "plan", t: "Your doctors and medicines" }, { k: "plan", t: "Plans side by side" }], notes: "Plaud on. Disclaimer in the first minute. Scope before plan talk." },
      { id: "now", t: "Where you are today", points: [{ k: "said", t: "You told me you have Parts A and B only" }, { k: "ask", t: "Do you have drug coverage anywhere else?" }] },
      { id: "dental", t: "Dental", points: [{ k: "said", t: "You said dental was important to you" }, { k: "asked", t: "You asked whether implants are covered" }], notes: "Check the dental max and implant coverage in each SB." },
      { id: "compare", t: "The plans, side by side", exhibit: "sample-comparison.png", points: [{ k: "plan", t: "We'll narrow it to the plans that fit what you told me" }] },
      { id: "next", t: "Next steps", points: [{ k: "plan", t: "Annual Enrollment ends December 7" }] },
    ], links: [{ t: "Sunfire: plan search", u: "https://www.sunfirematrix.com/" }], close: {}, closeNote: "" }),
    why: "Original Medicare only; he may not know what drug coverage would add.", say: "“You mentioned you only have Parts A and B. Would you like to go over drug coverage?”", ready: "Whether he has drug coverage anywhere else." },
].map((r, i) => ({ id: id(), url: null, key: "", date: iso(0), order: i + 1, person: null, ghlContact: "", outcome: null, recording: false, verified: false, disclaimer: false, soa: false, nextStep: "", nextDate: null, notes: "", newEmail: "", newAddress: "", newPhone: "", calledAt: null, filed: false, ...r }));

const copy = (x) => JSON.parse(JSON.stringify(x));
async function getAll() {
  return {
    pulse: { rows: copy(state.pulse.filter((r) => r.status !== "Archived")) },
    campaigns: { rows: copy(state.campaigns) },
    content: { rows: copy(state.content) },
    partners: { rows: copy(state.partners) },
    field: { rows: copy(state.field) },
    portals: { rows: copy(state.portals) },
    log: { rows: copy(state.log) },
    calls: { rows: copy(state.calls) },
    playbook: { rows: copy(state.playbook) },
    callSessions: { rows: copy(state.callSessions) },
    team: { rows: copy(state.team) },
    announcements: { rows: copy(state.announcements) },
    comms: { rows: copy(state.comms) },
  };
}
const find = (t, i) => { const r = state[t].find((x) => x.id === i); if (!r) throw Object.assign(new Error("not found"), { status: 404 }); return r; };
async function setPulse(i, f) { return copy(Object.assign(find("pulse", i), f)); }
async function updateCampaign(i, f) { return copy(Object.assign(find("campaigns", i), f)); }
async function createCampaign(f) { const r = { id: id(), carriers: [], leads: null, appointments: null, enrollments: null, status: "Running", notes: "", tracking: "", match: "", ...f }; state.campaigns.unshift(r); return copy(r); }
async function updateContent(i, f) { return copy(Object.assign(find("content", i), f)); }
async function createContent({ title, kind, brief, campaign, image }) {
  const r = { id: id(), url: null, title, kind, brief, campaign: campaign || null, photos: image ? 1 : 0, thumbs: 0, ig: "", fb: "", summary: "", cta: "", disclaimer: "", compliance: null, materialId: "", status: "Requested", postDate: null, created: new Date().toISOString() };
  state.content.unshift(r); return copy(r);
}
async function updatePartner(i, f) { return copy(Object.assign(find("partners", i), f)); }
async function updatePortal(i, f) { return copy(Object.assign(find("portals", i), f)); }
async function updateCall(i, f) { return copy(Object.assign(find("calls", i), f)); }
state.callSessions = [];
async function createCallSession(f) { const r = { id: "sess" + (state.callSessions.length + 1), ended: null, ...f }; state.callSessions.unshift(r); return copy(r); }
async function updateCallSession(i, f) { return copy(Object.assign(find("callSessions", i), f)); }
state.team = [
  { title: "Aaron Burton: co-op, January visit, building the Hawaii team", when: at(1, 13), with: "Aaron Burton", org: "Desert Skies (IFG)", kind: "Upline", status: "Prepped",
    agenda: [{ t: "Co-op money: has the ACH landed, what it can be spent on", done: true }, { t: "January visit: lock the dates", done: false }, { t: "First Medicare 101 during his visit, for OEP", done: false }],
    strategy: "Aaron wants you as his go-to in Hawaii, visiting about once a quarter.\nDisruption is the opening: people who must choose need someone local.",
    goals: "Finish AEP strong by Dec 7\nJanuary: first Medicare 101 during his visit", team: "Agents who asked to come under you: ask how contracting works at IFG.",
    notes: "", decisions: "", followups: "", plaud: false, plaudMatch: "", processed: false, brief: null, key: "tm-demo-aaron" },
  { title: "Team call: AEP check-in", when: at(-6, 18), with: "The team", org: "", kind: "Team", status: "Held", agenda: [{ t: "Who still needs a review", done: true }],
    strategy: "", goals: "", team: "", notes: "Everyone has their HMSA list.", decisions: "Weekly call through Dec 7", followups: "", plaud: true, plaudMatch: "Team call · 6:02 PM", processed: true, brief: null, key: "tm-demo-team" },
].map((r) => ({ id: id(), url: null, ...r }));
state.announcements = [
  { title: "AEP final stretch", message: "Aloha team! AEP ends Monday, December 7. If you have clients you haven't reviewed yet, now's the time to reach out. Mahalo!", date: iso(0), status: "Ready", postedOn: null, pinned: true, from: "Claude" },
  { title: "Kiosk schedule", message: "This week's kiosk days: Salt Lake Wed and Thu, 8 to 12.", date: iso(-4), status: "Posted", postedOn: iso(-4), pinned: false, from: "Eric" },
].map((r) => ({ id: id(), url: null, created: new Date().toISOString(), ...r }));
state.comms = [
  { name: (state.calls[0] || {}).name + ": wants to keep his doctors; asked about dental", when: new Date(Date.now() - 3 * 3600e3).toISOString(), source: "Text", direction: "Both",
    snippet: 'Eric: "Aloha! Thanks for stopping by the kiosk. Would Tuesday or Wednesday work to go over your plan?"\n\nThem: "Wednesday morning is good. I want to keep Dr. Lee and I need dental work next year."',
    takeaways: "Wants to keep Dr. Lee.\nDental work coming next year.", person: (state.calls[0] || {}).person || null, ghlContact: "", ghl: true, key: "comm-demo-1" },
  { name: "Someone not on the list: HMSA coverage ends Dec 1", when: new Date(Date.now() - 26 * 3600e3).toISOString(), source: "Gmail", direction: "From them",
    snippet: 'Them: "My HMSA group plan ends December 1, so I need something new by then."', takeaways: "Needs coverage from Dec 1.", person: null, ghlContact: "", ghl: false, key: "comm-demo-2" },
].map((r) => ({ id: id(), url: null, ...r }));
async function updateTeamMeeting(i, f) { return copy(Object.assign(find("team", i), f)); }
async function createTeamMeeting(f) { const r = { id: id(), url: null, agenda: [], strategy: "", goals: "", team: "", notes: "", decisions: "", followups: "", plaud: false, plaudMatch: "", processed: false, brief: null, key: "", with: "", org: "", ...f }; state.team.unshift(r); return copy(r); }
async function updateAnnouncement(i, f) { return copy(Object.assign(find("announcements", i), f)); }
async function createAnnouncement(f) { const r = { id: id(), url: null, created: new Date().toISOString(), message: "", pinned: false, postedOn: null, ...f }; state.announcements.unshift(r); return copy(r); }
async function archiveAnnouncement(i) { state.announcements = state.announcements.filter((r) => r.id !== i); return { ok: true }; }
async function fileUrl() { return null; }
// Campaign Playbook (test data)
state.playbook = [
  { kind: "Venue", channel: "Seminar", name: "Test Diner – Windward (test data)", area: "Kaneohe", room: "Private room with TVs", capacity: 55, phone: "808-555-0101", cost: "Ask", av: "TVs", parking: "Free", status: "Called", body: "Test venue.", order: 1 },
  { kind: "Venue", channel: "Seminar", name: "Test Hall (test data)", area: "Salt Lake", room: "Large hall", capacity: 180, phone: "808-555-0102", cost: "$1,600", av: "Projector $50", parking: "Free", status: "Idea", order: 2 },
  { kind: "Rule", channel: "Seminar", name: "Educational vs. sales event", body: "Educational: general information only.\nSales: plan-specific; file with carriers.", order: 1 },
  { kind: "Rule", channel: "Kiosk", name: "At the kiosk", body: "SOA before plan-specific talk.\nLog contacts in GHL the same day.", order: 1 },
  { kind: "Deck", channel: "Seminar", name: "Medicare 101 (test data)", carrier: "Devoted", link: "https://example.com/deck", body: "Test deck.", order: 1 },
].map((r) => ({ id: id(), url: null, area: "", room: "", capacity: null, phone: "", email: "", website: "", cost: "", av: "", parking: "", status: "", body: "", carrier: "", link: "", campaigns: [], checked: null, files: [], ...r }));
async function createPlay(f) { const r = { id: id(), url: null, files: [], campaigns: [], ...f }; state.playbook.push(r); return copy(r); }
async function updatePlay(i, f) { return copy(Object.assign(find("playbook", i), f)); }
async function archivePlay(i) { state.playbook = state.playbook.filter((r) => r.id !== i); return { ok: true }; }
async function attachPlayFile(i, { name }) { return copy(Object.assign(find("playbook", i), { files: [{ name }] })); }

module.exports = { getAll, setPulse, updateCampaign, createCampaign, updateContent, createContent, updatePartner, updatePortal, updateCall, createCallSession, updateCallSession,
  updateTeamMeeting, createTeamMeeting, updateAnnouncement, createAnnouncement, archiveAnnouncement, fileUrl,
  createPlay, updatePlay, archivePlay, attachPlayFile };
