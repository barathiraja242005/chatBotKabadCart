'use strict';
const http = require('http');
const rag  = require('./rag');

const PORT            = process?.env?.PORT || 3000;
const HOST            = process?.env?.HOST || '0.0.0.0';
const HIGH_CONFIDENCE = 2.0; // question-level BM25 score above which we return FAQ directly

// ─── FAQ DATA ────────────────────────────────────────────────────────────────
const FAQS = [
  { id: 1,  s: "Booking", q: "How do I book a doorstep scrap pickup with KabadCart?", a: "You can book a doorstep scrap pickup by visiting the KabadCart website, downloading our mobile app, or sending a message to our official WhatsApp business number. Once on the booking page, select your waste categories, estimate the weight, choose a convenient date and time slot, and enter your address to confirm." },
  { id: 2,  s: "Booking", q: "Is the doorstep scrap pickup service free?", a: "Yes, KabadCart provides completely free doorstep scrap collection services with no hidden charges for labor, loading, or transport. Our collection executives will handle the physical lifting and loading from your house, apartment floor, or office building directly to our transport vehicles at zero cost to you." },
  { id: 3,  s: "Booking", q: "What is the minimum weight requirement for a KabadCart pickup?", a: "KabadCart requires a minimum scrap weight of 15 kilograms (or an estimated scrap value of ₹250) to schedule a free doorstep pickup. This threshold helps optimize our transport routes and fuel emissions, ensuring our ecological footprint remains positive during collection." },
  { id: 4,  s: "Booking", q: "What happens if I have less than the minimum weight limit?", a: "If your scrap weighs less than 15 kg, you can combine multiple material types (like stacking old newspapers with plastic bottles) or coordinate a joint pickup slot with your neighbors. Alternatively, you can drop off small quantities of scrap at any of our local KabadCart neighborhood aggregation centers." },
  { id: 5,  s: "Booking", q: "Can I reschedule or cancel my scrap pickup booking?", a: "Yes, you can easily reschedule or cancel your pickup booking up to two hours before your scheduled slot through the app dashboard or by tapping the link in your confirmation SMS. There are no cancellation fees or penalties for rescheduling." },
  { id: 6,  s: "Booking", q: "What areas and cities does KabadCart operate in?", a: "KabadCart currently operates only in Jaipur. Expansion to major metropolitan areas across India, including Delhi-NCR, Mumbai, Bengaluru, Hyderabad, Chennai, and Pune, is part of our future roadmap, with further plans to expand into Tier-2 cities. You can check service availability in your specific locality by entering your postal PIN code on our app or homepage." },
  { id: 7,  s: "Booking", q: "Do I need to sort my scrap before the pickup team arrives?", a: "No, you do not need to sort your scrap, but separating papers, metals, and plastics beforehand accelerates the weighing process and ensures you get paid faster. If your scrap is mixed, our trained collection executives will help you sort it at the time of pickup using separate collection bins." },
  { id: 8,  s: "Booking", q: "What are KabadCart's operational hours and pickup slots?", a: "KabadCart pickups operate seven days a week from 9:00 AM to 7:00 PM, offering flexible two-hour time slots to fit your schedule. You can choose your preferred slot during the booking process, and our executive will call you 30 minutes before arrival." },
  { id: 9,  s: "Booking", q: "Is it safe to let KabadCart collectors into my home?", a: "Yes, it is entirely safe because all KabadCart collection executives are background-verified, wear official uniforms, carry digital ID cards, and are tracked in real-time via GPS. When an executive is assigned, you will receive their photograph, name, and contact details via SMS or app notification for verification before they knock." },
  { id: 10, s: "Booking", q: "Can I book a recurring scrap collection for my housing society or office?", a: "Yes, housing societies, corporate offices, and retail stores can set up weekly, bi-weekly, or monthly recurring pickup schedules through our KabadCart Business portal. This automated service helps commercial entities maintain zero-waste protocols with detailed compliance reports." },
  { id: 11, s: "Pricing & Payments", q: "How does KabadCart weigh the scrap materials?", a: "KabadCart weighs all scrap materials using ISO-certified digital hanging scales or heavy-duty digital platform scales at your doorstep. Our scales are calibrated regularly and feature double-sided LED screens so both you and our executive can read the weight measurements simultaneously." },
  { id: 12, s: "Pricing & Payments", q: "How do I know KabadCart's weighing scales are accurate?", a: "Our digital scales are officially stamped and verified by the Department of Legal Metrology, and we carry standard 5 kg calibration weights to let you test the scale's accuracy on the spot. This eliminates the age-old practice of traditional scrap dealers using rigged spring scales or magnetic manual weights." },
  { id: 13, s: "Pricing & Payments", q: "Where can I see KabadCart's latest scrap rates?", a: "You can view our live, daily-updated scrap price list directly on the KabadCart mobile app or under the 'Daily Rates' page on our website. Our rates are linked to regional commodities markets to ensure you receive the most competitive prices for your materials." },
  { id: 14, s: "Pricing & Payments", q: "Why do scrap rates change so frequently?", a: "Scrap metal, paper, and plastic prices change because they are traded commodities whose value depends on global demand, supply chain logistics, and fuel costs. For instance, when global crude oil prices rise, the cost of manufacturing virgin plastic increases, driving up the value of recycled plastics." },
  { id: 15, s: "Pricing & Payments", q: "Can I negotiate the scrap prices with the pickup team?", a: "No, KabadCart rates are fixed and non-negotiable to maintain fairness and transparency for all customers. The rates displayed on our app at the time of your booking are lock-in rates that will be applied to your transaction." },
  { id: 16, s: "Pricing & Payments", q: "How does KabadCart pay me for my scrap?", a: "KabadCart pays you instantly at the time of weighing via digital wallets (Paytm, PhonePe, Google Pay), UPI transfer, bank transfer, or cash according to your preference. Once the weights are locked into our app, the invoice is generated and the payment is triggered in real-time." },
  { id: 17, s: "Pricing & Payments", q: "Does KabadCart offer bulk commercial pricing for businesses?", a: "Yes, we offer premium bulk pricing matrices for offices, factories, and warehouses with scrap volume exceeding 500 kilograms. You can request a specialized commercial quote by submitting photographs of your scrap to our bulk B2B desk." },
  { id: 18, s: "Pricing & Payments", q: "Do you charge any labor or transport fees from the scrap payouts?", a: "No, KabadCart never deducts any handling, labor, sorting, or transportation fees from your final scrap weight payout. The weight multiplied by the daily category rate equals the exact amount transferred to your account." },
  { id: 19, s: "Paper & Cardboard", q: "Can I recycle cardboard pizza boxes with food stains?", a: "No, cardboard stained with cheese, grease, or sauce residue cannot be recycled because the organic oils contaminate the chemical pulping wash. Rinsing cannot remove oil from paper fibers, resulting in defective batches during recycling. We recommend ripping off and recycling only the clean top lid, throwing the oily bottom in the wet waste bin." },
  { id: 20, s: "Paper & Cardboard", q: "Why does my local kabadiwala refuse to buy old school textbooks?", a: "Many informal kabadiwalas refuse school textbooks because the covers are coated in plastic lamination, and the binding glues are difficult to separate from high-quality paper. KabadCart accepts textbooks, routing them to industrial hydrapulpers equipped with mechanical screens that easily filter out adhesives and plastic sheets." },
  { id: 21, s: "Paper & Cardboard", q: "Can I recycle glossy magazines and promotional pamphlets?", a: "Yes, glossy magazines, brochures, and pamphlets are fully recyclable, though they undergo a slightly longer bleaching and de-inking phase. The gloss is typically created using natural clay coatings rather than plastic, which is washed away during the initial pulping slurry process." },
  { id: 22, s: "Paper & Cardboard", q: "Do I need to remove staples, pins, or plastic tape from paper piles?", a: "You do not need to remove metal staples or paperclips, but you must peel off heavy plastic shipping tape and plastic spiral bindings from notebooks. Industrial paper recyclers use magnetic separators to extract metal clips, but large plastic sheets can clog the pulping screens." },
  { id: 23, s: "Paper & Cardboard", q: "What happens if my paper scrap gets wet during rain?", a: "Wet paper scrap cannot be recycled because moisture degrades cellulose fibers and quickly leads to mold growth, which ruins the batch. Please store your paper piles in a dry indoor area until the KabadCart collection executive arrives." },
  { id: 24, s: "Paper & Cardboard", q: "Are thermal paper receipts recyclable?", a: "No, thermal paper receipts (like ATM and grocery bills) should not be recycled because they are coated with Bisphenol A (BPA) or Bisphenol S (BPS), which are toxic endocrine disruptors. Recycling them leaches these chemicals into the water supply and contaminates recycled consumer paper items like tissues." },
  { id: 25, s: "Metals", q: "Can I sell rusted iron gates and steel rods for recycling?", a: "Yes, rusted iron and steel scrap can be recycled because the rust is oxidized and removed during high-temperature smelting in electric arc furnaces. While we accept rusted items, keep in mind that severe corrosion reduces the metal's thickness, resulting in a slightly lower overall weight." },
  { id: 26, s: "Metals", q: "What is the difference in scrap value between ferrous and non-ferrous metals?", a: "Ferrous metals contain iron, are magnetic, and are cheaper due to high abundance, while non-ferrous metals do not contain iron, are non-magnetic, and command higher scrap value. Common ferrous metals include structural steel and cast iron, while high-value non-ferrous metals include copper, brass, aluminum, and lead." },
  { id: 27, s: "Metals", q: "Are empty deodorant aerosol cans recyclable?", a: "Yes, empty steel and aluminum aerosol cans are recyclable, but they must be completely empty of pressure and contents before disposal. If a pressurized gas remains inside, it can ignite or explode inside recycling shredders. We recommend discharging all residual gas before pickup." },
  { id: 28, s: "Metals", q: "Why does copper scrap fetch a much higher price than iron?", a: "Copper is highly valued because it is expensive to mine, highly conductive, and in high demand for green technologies like electric vehicle motors and solar grids. Recycling copper requires 85% less energy than mining new copper, making recycled copper a highly sought-after industrial raw material." },
  { id: 29, s: "Metals", q: "Can I recycle compressed aluminum foil and food trays?", a: "Yes, aluminum foil and take-out trays are recyclable, provided they are rinsed clean of food oil and compressed into tight balls at least 2 inches in diameter. If the foil is loose and flat, it can burn up or get blown away by air currents inside industrial furnaces." },
  { id: 30, s: "Metals", q: "Do I need to wash tin cans before selling them to KabadCart?", a: "Yes, you should rinse tin and steel cans to remove food remains, which prevents foul odors, insect infestations, and contamination during transport. You do not need to remove the paper labels, as they are burned away during smelting." },
  { id: 31, s: "E-Waste", q: "What items are officially classified as e-waste under Indian rules?", a: "E-waste under the Indian E-Waste Management Rules includes any discarded electronic or electrical equipment, such as computers, smartphones, chargers, extension cords, white goods (fridges, ACs), and batteries. Essentially, any item that requires an electrical plug or battery to function is classified as e-waste." },
  { id: 32, s: "E-Waste", q: "Why is throwing e-waste into regular garbage bins hazardous?", a: "E-waste contains toxic substances like mercury, lead, cadmium, and brominated flame retardants that can leach into soil and contaminate groundwater if left in unlined landfills. Additionally, throwing batteries in trash bins creates a severe fire hazard inside municipal waste trucks." },
  { id: 33, s: "E-Waste", q: "How does KabadCart guarantee data privacy for recycled laptops and phones?", a: "KabadCart ensures data security by physically shredding storage chips or using industrial-grade software degaussing to wipe all data-bearing drives before recycling. We provide digital data destruction certificates for devices processed through our authorized channels." },
  { id: 34, s: "E-Waste", q: "What is the safest way to dispose of a swollen phone battery?", a: "A swollen lithium-ion battery should be placed in a non-flammable container filled with sand or cat litter, kept in a cool place, and handed to an authorized recycler immediately. Do not drop, squeeze, or puncture the battery, as exposing the inner lithium to oxygen will cause an immediate chemical fire." },
  { id: 35, s: "E-Waste", q: "Can I sell non-working or burnt appliances like motors or mixer-grinders?", a: "Yes, KabadCart purchases non-working, old, or burnt appliances because they contain recyclable copper wire windings and high-grade steel frames. Even if the motor is dead, the raw metals inside hold significant recycling value." },
  { id: 36, s: "E-Waste", q: "Does KabadCart provide an official E-Waste Disposal Certificate?", a: "Yes, KabadCart issues official, audit-ready E-Waste Disposal Certificates to commercial firms and institutional partners upon recycling completion. This certificate acts as proof of compliance under local environmental audits and Extended Producer Responsibility (EPR) regulations." },
  { id: 37, s: "E-Waste", q: "How are hazardous gases like CFCs recovered from old refrigerators?", a: "Certified recycling centers use closed-loop vacuum recovery units to drain chlorofluorocarbon (CFC) and hydrofluorocarbon (HFC) gases into steel cylinders for destruction. This prevents these highly potent greenhouse gases from venting into the atmosphere and depleting the ozone layer." },
  { id: 38, s: "E-Waste", q: "What happens to the plastics recovered from electronic devices?", a: "The plastic casings are shredded, sorted by polymer type (usually ABS or polycarbonate), washed, and pelletized into recycled plastic raw materials. These pellets are sold to manufacturers to create new electronic housings, car components, and industrial crates." },
  { id: 39, s: "Vehicle Scrappage", q: "What is India's Vehicle Scrappage Policy of 2021?", a: "The Vehicle Scrappage Policy is a government program to phase out unfit, polluting vehicles by mandating automated fitness tests for commercial vehicles over 15 years and private vehicles over 20 years. If a vehicle fails this test, it cannot be registered again and must be scrapped at an authorized Registered Vehicle Scrapping Facility (RVSF)." },
  { id: 40, s: "Vehicle Scrappage", q: "Is it mandatory to scrap my private car after 20 years?", a: "No, scrapping is not mandatory based purely on age; it is only mandatory if your vehicle fails the automated fitness test and cannot be repaired. However, in Delhi-NCR, National Green Tribunal (NGT) rules override this, completely banning diesel cars older than 10 years and petrol cars older than 15 years regardless of fitness." },
  { id: 41, s: "Vehicle Scrappage", q: "What is a Certificate of Deposit in vehicle scrapping and how do I use it?", a: "A Certificate of Deposit (COD) is the legal proof of scrapping issued by an RVSF, which you can use to claim tax rebates, registration fee waivers, and up to 5% discounts on a new car purchase. This certificate can also be sold or transferred to other buyers purchasing new vehicles." },
  { id: 42, s: "Vehicle Scrappage", q: "What documents are required to scrap my two-wheeler or four-wheeler?", a: "To scrap your vehicle, you must submit the original Registration Certificate (RC), a copy of the owner's Aadhar Card, PAN Card, bank details, and a clear police verification certificate proving no active crime cases are linked to the chassis. KabadCart helps facilitate this document verification digitally." },
  { id: 43, s: "Vehicle Scrappage", q: "Can I scrap a vehicle registered in another state in India?", a: "Yes, you can scrap an out-of-state vehicle, but you must first obtain a No Objection Certificate (NOC) from the registering RTO of the original state. Once the NOC is uploaded, the scrapping facility can deregister the vehicle and issue the scrappage certificate." },
  { id: 44, s: "Vehicle Scrappage", q: "How does KabadCart ensure my scrapped car's chassis number is not misused?", a: "We cut out the chassis plate containing the Vehicle Identification Number (VIN), photograph it for RTO records, and physically destroy it before shredding the car. The RTO then marks the vehicle as permanently deregistered in the Vahan database, legally ending your liability." },
  { id: 45, s: "Vehicle Scrappage", q: "Can I get a tax rebate on a new car using my scrappage certificate?", a: "Yes, presenting your scrappage Certificate of Deposit yields up to a 25% road tax concession on new personal vehicles and a 15% concession on new commercial vehicles. This concession is applied by your local RTO at the time of registering your new vehicle." },
  { id: 46, s: "Plastics & Glass", q: "What do the plastic numbers 1 to 7 on containers represent?", a: "The numbers 1 to 7 are Resin Identification Codes that represent the specific polymer from which the plastic is made. Code 1 is PET (beverage bottles), Code 2 is HDPE (shampoo bottles), Code 3 is PVC (pipes), Code 4 is LDPE (bags), Code 5 is PP (tub containers), Code 6 is PS (styrofoam), and Code 7 includes mixed polymers." },
  { id: 47, s: "Plastics & Glass", q: "Why are potato chip packets and wrapper foils so difficult to recycle?", a: "Chip packets are difficult to recycle because they are made of Multi-Layered Plastic (MLP) containing thin layers of aluminum foil sandwiched between plastic sheets. Separating these micro-layers is economically unfeasible, so KabadCart routes MLPs to high-temperature co-processing in cement kilns or aggregate mixers for road building." },
  { id: 48, s: "Plastics & Glass", q: "Is glass infinitely recyclable without losing its quality?", a: "Yes, glass is 100% infinitely recyclable and can be melted down repeatedly to create new bottles and jars without any loss in purity or strength. Recycling glass is highly efficient because crushed recycled glass (cullet) melts at a much lower temperature than raw sand, saving energy and cutting emissions." },
  { id: 49, s: "Plastics & Glass", q: "What happens to plastic takeout bags and thin milk packets in India?", a: "Thin plastic bags and milk packets are shredded and melted down to produce lower-grade plastics like industrial pipes, garbage liners, and plastic lumber. The government bans bags below 120 microns to encourage thick, highly reusable plastic options." },
  { id: 50, s: "Plastics & Glass", q: "What does KabadCart do with low-value, non-recyclable household plastics?", a: "KabadCart routes low-value, non-recyclable plastics to authorized waste-to-energy plants or cement factories for co-processing. In these high-temperature facilities (exceeding 1400°C), the plastic acts as clean fuel, burning completely with zero residue and preventing landfill piles." },
];

// ─── INPUT CLEANING ──────────────────────────────────────────────────────────

// Strip HTML tags and control characters; preserve Unicode (₹, etc.)
function sanitize(text) {
  return text
    .replace(/<[^>]*>/g, ' ')
    .replace(/[\x00-\x1F\x7F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Common typo corrections applied before tokenization
const TYPOS = {
  scarp: 'scrap',        scraps: 'scrap',
  recycel: 'recycle',    recyle: 'recycle',    recycleing: 'recycling',
  kabadkar: 'kabadcart', kabaadcart: 'kabadcart',
  availble: 'available', avalible: 'available', avaliable: 'available',
  catagory: 'category',  catagories: 'categories',
  minmum: 'minimum',     mimimum: 'minimum',   minium: 'minimum',
  paymant: 'payment',    payement: 'payment',
  aluminium: 'aluminum',
  wieght: 'weight',      wheight: 'weight',
  ewastes: 'ewaste',
};

function correctTypos(text) {
  return text.replace(/\b\w+\b/g, w => TYPOS[w.toLowerCase()] || w);
}

// ─── TEXT PROCESSING ─────────────────────────────────────────────────────────
const STOP = new Set([
  'a','an','the','is','are','was','were','be','been','being','have','has','had',
  'do','does','did','will','would','could','should','may','might','shall','can',
  'i','me','my','we','our','you','your','he','she','it','they','them','their',
  'this','that','these','those','with','for','on','at','by','from','to','of',
  'in','into','or','and','but','not','no','so','if','as','up','out','how',
  'what','when','where','why','which','who','any','all','each','every','both',
  'few','more','most','some','than','then','there','about','after','before',
  'also','just','very','get','go','use','make','need','want','give','take',
  'come','know','look','see','tell','try','keep','put','same','back','much',
  'even','off','between','during','using','used','via','let','well','too','its'
]);

const GREETING = new Set(['hi','hello','hey','howdy','hiya','greetings','namaste']);

function tokenize(text) {
  return text.toLowerCase()
    .replace(/['‘’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(w => w.length > 1 && !STOP.has(w));
}

function stem(w) {
  if (w.length < 4) return w;
  if (w.endsWith('tion')) return w.slice(0, -4);
  if (w.endsWith('ing'))  return w.slice(0, -3);
  if (w.endsWith('ied'))  return w.slice(0, -3) + 'y';
  if (w.endsWith('ed'))   return w.slice(0, -2);
  if (w.endsWith('ly'))   return w.slice(0, -2);
  if (w.endsWith('ies'))  return w.slice(0, -3) + 'y';
  if (w.endsWith('es') && w.length > 4) return w.slice(0, -2);
  if (w.endsWith('s')  && w.length > 3) return w.slice(0, -1);
  return w;
}

// Domain synonym map: query word → canonical token that appears in FAQ text
const SYNONYMS = {
  laptop: 'laptop', laptops: 'laptop', computer: 'laptop', pc: 'laptop', notebook: 'laptop',
  phone: 'phone', mobile: 'phone', smartphone: 'phone', handset: 'phone',
  fridge: 'refrigerator', refrigerator: 'refrigerator', ac: 'air', aircondit: 'air',
  car: 'vehicl', vehicle: 'vehicl', automobil: 'vehicl', bike: 'vehicl', scooter: 'vehicl',
  ewaste: 'ewast', electronic: 'electron', gadget: 'electron', applianc: 'electron',
  newsprint: 'newspaper', newspap: 'newspaper', book: 'book', textbook: 'textbook',
  copper: 'copper', aluminium: 'aluminum', aluminium: 'aluminum', tin: 'tin',
  rust: 'rust', rusted: 'rust', corroded: 'rust',
  pay: 'pay', payment: 'pay', paid: 'pay', earn: 'pay', money: 'pay',
  schedule: 'book', appoint: 'book', arrang: 'book',
  cancel: 'cancel', reschedul: 'reschedul',
  weight: 'weight', kg: 'kilogram', kilo: 'kilogram', kilogram: 'kilogram',
  rate: 'rate', price: 'rate', pric: 'rate', cost: 'rate',
  safe: 'safe', safeti: 'safe', secur: 'safe', safety: 'safe', secure: 'safe', security: 'safe',
  certif: 'certif', document: 'document', doc: 'document',
  // location queries → "area" which is in FAQ #6 question tokens
  locat: 'area', location: 'area', bas: 'area', address: 'area', headquart: 'area',
  citi: 'city', jaipur: 'city', rajasthan: 'area', india: 'area',
};

function process(text) {
  return tokenize(text).map(w => {
    const s = stem(w);
    return SYNONYMS[s] || SYNONYMS[w] || s;
  });
}

// ─── INTENT DETECTION (for meta/overview queries) ────────────────────────────
// Match on raw lowercase message — stopword removal would strip "what", "all", etc.
const SERVICES_INTENT_RE = /\b(what|which|list|tell me).{0,50}(service|offer|accept|recycle|collect|do you|pick ?up|available|provide)\b|\b(services?|offerings?)\b.{0,30}\b(available|all|list|offer)\b|\bwhat (all|can|do) (you|kabadcart)\b/i;
const MORE_INFO_RE = /\bmore (info|information|detail|about|on (this|it|that))\b|\btell me more\b|\belaborat\b|\bexpand\b|\bexplain more\b|\bhow (do i|can i) (get|find) more\b|\blearn more\b|\bmore\??\s*$/i;

// Scrap category/material overview queries
// Catches: "what scrap categories", "types of scrap", "what all scrap do you accept", "list materials"
// Does NOT catch specific material queries like "do you accept cardboard" (handled by BM25)
const CATEGORY_INTENT_RE = /\bwhat\s+(?:all\s+)?(?:scrap\s+|waste\s+)?(?:categor\w*|types?|kinds?|material\w*|items?|scrap|waste)\b.{0,60}(?:accept|collect|buy|sell|recycle|available|take|offer)\b|\b(?:categor\w*|types?|kinds?)\s+of\s+(?:scrap|waste|material)\b|\blist\s+(?:all\s+)?(?:scrap|categor\w*|type\w*|material)\b|\bwhat\s+(?:scrap|material|waste|items?)\s+(?:do\s+you|does\s+kabadcart|can\s+(?:i|we))\s+(?:sell|give|recycle)\b|\bdo\s+(?:you|kabadcart)\s+(?:accept|buy|collect|take|purchase|recycle)\b/i;

// Price lookup queries — "what is the price of paper", "today's rate", "can i get current price", etc.
// Deliberately excludes explanatory queries like "why do rates change"
const PRICE_QUERY_RE = /\b(what.?s?|how much|can i get|tell me|show me|give me|is there|get)\b.{0,40}\b(price|rate|cost|value)\b|\b(price|rate|cost)\s+(of|for)\s+\w|\btoday.?s\s+(price|rate)\b|\bcurrent\s+(price|rate)\b|\blive\s+(price|rate)\b|\bper\s*kg\b|\bper\s*kilogram\b|\blatest\s+(price|rate)\b/i;

const CATEGORIES_REPLY =
`KabadCart accepts and recycles the following scrap categories:

• Paper & Cardboard — newspapers, magazines, textbooks, office paper, cardboard boxes
• Metals (Ferrous & Non-Ferrous) — iron, steel, copper, aluminium, brass, tin, aerosol cans
• E-Waste & Electronics — smartphones, laptops, computers, TVs, fridges, ACs, motors, batteries
• Plastics — PET bottles, HDPE containers, plastic bags, multi-layer packaging
• Glass — bottles and jars (100% infinitely recyclable)
• Vehicle Scrappage — cars, bikes, and commercial vehicles (with deregistration support)

Minimum pickup: 15 kg or ₹250 estimated value. Free doorstep collection in Jaipur.
Ask me about any category for more details!`;

const SERVICES_REPLY =
`KabadCart provides the following services:

• Free Doorstep Scrap Pickup — collect paper, metals, plastics, and e-waste from your home or office (min. 15 kg or ₹250 value)
• Paper & Cardboard Recycling — newspapers, magazines, textbooks, cardboard
• Metal Recycling — iron, steel, copper, aluminum, brass, aerosol cans, tin
• E-Waste & Electronics Disposal — phones, laptops, appliances; with certified data destruction
• Vehicle Scrappage — documentation support, Certificate of Deposit, and tax rebates
• Plastic & Glass Recycling — sorted by polymer type and routed to appropriate facilities
• Bulk B2B Pickup — custom pricing for offices, factories, and warehouses (500 kg+)
• Recurring Collection — weekly/monthly schedules for housing societies and corporate offices

Ask me about any of these for more details!`;

// Build a section → FAQs lookup for "more info" responses
const BY_SECTION = {};
FAQS.forEach(f => { (BY_SECTION[f.s] = BY_SECTION[f.s] || []).push(f); });

// Bot identity questions — "what is your name", "who are you", "are you a bot"
const BOT_IDENTITY_RE = /\b(what|who)\s+(is|are|r)\s+(your|ur)\s*(name|identity)?\b|\bare\s+you\s+(a\s+)?(bot|robot|ai|human|real|chatbot|assistant|machine)\b|\bwho\s+are\s+you\b|\bwhat\s+are\s+you\b|\bintroduce\s+yourself\b|\byour\s+name\b/i;

function detectIntent(msg) {
  if (BOT_IDENTITY_RE.test(msg))    return { type: 'identity' };
  if (CATEGORY_INTENT_RE.test(msg)) return { type: 'category' };
  if (SERVICES_INTENT_RE.test(msg)) return { type: 'services' };
  if (MORE_INFO_RE.test(msg))       return { type: 'more' };
  if (PRICE_QUERY_RE.test(msg))     return { type: 'price' };
  return null;
}

function relatedReply(lastFaqId) {
  const last = FAQS.find(f => f.id === lastFaqId);
  if (!last) return "Could you clarify what topic you'd like more information on? You can ask about booking, pricing, e-waste, paper, metals, plastics, or vehicle scrappage.";

  const siblings = BY_SECTION[last.s].filter(f => f.id !== last.id).slice(0, 3);
  if (!siblings.length) return `That covers everything I have under "${last.s}". Feel free to ask about another topic!`;

  const lines = [`Here are more questions about "${last.s}":\n`];
  siblings.forEach((f, i) => {
    lines.push(`${i + 1}. ${f.q}\n   ${f.a.slice(0, 120)}…`);
  });
  lines.push('\nAsk me any of these for the full answer.');
  return lines.join('\n');
}

// ─── BM25 INDEX (built once at startup) ──────────────────────────────────────
const DOCS = FAQS.map(f => {
  const qtoks = process(f.q);
  const atoks = process(f.a);
  // Combined tf for retrieval (question 3x, answer 1x)
  const tf = {};
  qtoks.forEach(t => { tf[t] = (tf[t] || 0) + 3; });
  atoks.forEach(t => { tf[t] = (tf[t] || 0) + 1; });
  // Question-only tf for confidence scoring
  const qtf = {};
  qtoks.forEach(t => { qtf[t] = (qtf[t] || 0) + 1; });
  return { faq: f, tf, len: qtoks.length, qtf };
});

const DF  = {};
const QDF = {};
DOCS.forEach(({ tf, qtf }) => {
  Object.keys(tf).forEach(t =>  { DF[t]  = (DF[t]  || 0) + 1; });
  Object.keys(qtf).forEach(t => { QDF[t] = (QDF[t] || 0) + 1; });
});

const N      = FAQS.length;
const AVG_DL = DOCS.reduce((s, d) => s + d.len, 0) / N;
const K1     = 1.5;
const B      = 0.75;

function findMatch(query) {
  const qtoks = process(query);
  if (!qtoks.length) return { faq: null, score: 0, qscore: 0 };

  let best = null, bestScore = 0, bestQScore = 0, bestMatched = 0;

  for (const doc of DOCS) {
    let score = 0, qscore = 0, matched = 0;
    for (const t of qtoks) {
      // Combined score (question + answer)
      const tf = doc.tf[t];
      if (tf) {
        const idf = Math.log((N - (DF[t] || 1) + 0.5) / ((DF[t] || 1) + 0.5) + 1);
        score += idf * (tf * (K1 + 1)) / (tf + K1 * (1 - B + B * doc.len / AVG_DL));
        matched++;
      }
      // Question-only score (true semantic match)
      const qtf = doc.qtf[t];
      if (qtf) {
        const idf = Math.log((N - (QDF[t] || 1) + 0.5) / ((QDF[t] || 1) + 0.5) + 1);
        qscore += idf * (qtf * (K1 + 1)) / (qtf + K1 * (1 - B + B * doc.len / AVG_DL));
      }
    }
    if (score > bestScore) { bestScore = score; bestQScore = qscore; best = doc.faq; bestMatched = matched; }
  }

  // For 2+ token queries require ≥2 matched tokens OR a high-scoring single match.
  // High score means the word is discriminative (rare in the corpus); low score is an
  // incidental hit on a common word like "price" or a country name like "india".
  const minMatch = qtoks.length >= 2 ? 2 : 1;
  const valid = bestScore >= 0.6 && (bestMatched >= minMatch || bestScore >= 4.5);
  return { faq: valid ? best : null, score: bestScore, qscore: bestQScore };
}

// ─── CHAT UI (self-contained HTML) ───────────────────────────────────────────
const SUGGESTIONS = [
  "How do I book a pickup?",
  "Is the pickup service free?",
  "What is the minimum weight?",
  "How will I get paid?",
  "Which cities are covered?",
  "How to dispose of old laptop?",
];

const HTML = /* html */`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>KabadCart Assistant</title>
<style>
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;background:#f0f4f0;height:100dvh;display:flex;align-items:center;justify-content:center}
#app{width:100%;max-width:480px;height:100dvh;max-height:720px;background:#fff;border-radius:16px;box-shadow:0 8px 32px rgba(0,0,0,.12);display:flex;flex-direction:column;overflow:hidden}
header{background:#1b5e20;color:#fff;padding:14px 18px;display:flex;align-items:center;gap:10px;flex-shrink:0}
header .avatar{width:36px;height:36px;background:#4caf50;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:18px}
header .info{flex:1}
header h1{font-size:15px;font-weight:600;letter-spacing:.2px}
header p{font-size:11px;opacity:.8;margin-top:1px}
.dot{width:8px;height:8px;background:#69f0ae;border-radius:50%;box-shadow:0 0 0 2px rgba(105,240,174,.3);animation:pulse 2s infinite}
@keyframes pulse{0%,100%{opacity:1}50%{opacity:.5}}
#chat{flex:1;overflow-y:auto;padding:16px;display:flex;flex-direction:column;gap:10px;scroll-behavior:smooth}
#chat::-webkit-scrollbar{width:4px}
#chat::-webkit-scrollbar-thumb{background:#c8e6c9;border-radius:2px}
.bubble{max-width:82%;padding:10px 14px;border-radius:18px;font-size:13.5px;line-height:1.5;word-break:break-word}
.bubble.bot{background:#f1f8e9;color:#1b2e1b;border-bottom-left-radius:4px;align-self:flex-start;box-shadow:0 1px 3px rgba(0,0,0,.07)}
.bubble.user{background:#2e7d32;color:#fff;border-bottom-right-radius:4px;align-self:flex-end}
.matched{font-size:11px;color:#558b2f;margin-top:5px;font-style:italic}
.src-badge{display:inline-block;font-size:10px;padding:1px 7px;border-radius:10px;margin-top:5px;font-weight:600;letter-spacing:.3px}
.src-faq{background:#e8f5e9;color:#2e7d32}
.src-rag{background:#e3f2fd;color:#1565c0}
.src-fallback{background:#fafafa;color:#999}
.typing{display:flex;gap:4px;align-items:center;padding:12px 16px}
.typing span{width:7px;height:7px;background:#aed581;border-radius:50%;animation:bounce .9s infinite}
.typing span:nth-child(2){animation-delay:.15s}
.typing span:nth-child(3){animation-delay:.3s}
@keyframes bounce{0%,80%,100%{transform:translateY(0)}40%{transform:translateY(-6px)}}
#chips{padding:8px 14px;display:flex;gap:6px;overflow-x:auto;flex-shrink:0;border-top:1px solid #f1f8e9}
#chips::-webkit-scrollbar{display:none}
.chip{white-space:nowrap;font-size:11.5px;padding:5px 11px;border:1.5px solid #4caf50;border-radius:20px;cursor:pointer;color:#2e7d32;background:#fff;flex-shrink:0;transition:all .15s}
.chip:hover,.chip:focus{background:#e8f5e9;outline:none}
#form{padding:10px 12px;border-top:1px solid #e8f5e9;display:flex;gap:8px;flex-shrink:0;background:#fafffe}
#input{flex:1;padding:10px 14px;border:1.5px solid #c8e6c9;border-radius:24px;font-size:13.5px;outline:none;transition:border-color .2s;background:#fff}
#input:focus{border-color:#4caf50}
#send{width:40px;height:40px;border-radius:50%;background:#2e7d32;border:none;cursor:pointer;display:flex;align-items:center;justify-content:center;flex-shrink:0;transition:background .15s}
#send:hover{background:#1b5e20}
#send svg{fill:#fff;width:18px;height:18px}
@media(max-height:600px){header{padding:10px 14px}#chips{display:none}}
</style>
</head>
<body>
<div id="app">
  <header>
    <div class="avatar">♻</div>
    <div class="info">
      <h1>KabadCart Assistant</h1>
      <p>Recycling & scrap pickup support</p>
    </div>
    <div class="dot"></div>
  </header>
  <div id="chat"></div>
  <div id="chips">${SUGGESTIONS.map(s => `<button class="chip" onclick="send('${s.replace(/'/g,"\\'")}')">Q: ${s}</button>`).join('')}</div>
  <form id="form" onsubmit="return false">
    <input id="input" type="text" placeholder="Ask about scrap pickup, pricing, e-waste…" autocomplete="off" maxlength="300">
    <button id="send" type="submit" aria-label="Send">
      <svg viewBox="0 0 24 24"><path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/></svg>
    </button>
  </form>
</div>
<script>
const chat = document.getElementById('chat');
const input = document.getElementById('input');
const form  = document.getElementById('form');

let lastFaqId = null; // tracks the last successfully matched FAQ

function addMsg(text, type, matched, source) {
  const div = document.createElement('div');
  div.className = 'bubble ' + type;
  div.textContent = text;
  if (type === 'bot') {
    const row = document.createElement('div');
    row.style.display = 'flex'; row.style.alignItems = 'center'; row.style.gap = '6px'; row.style.marginTop = '5px';
    if (matched) {
      const m = document.createElement('span');
      m.className = 'matched'; m.style.margin = '0';
      m.textContent = '— ' + matched;
      row.appendChild(m);
    }
    if (source && source !== 'intent' && source !== 'fallback') {
      const b = document.createElement('span');
      const labels = { faq: ['📋 FAQ','src-faq'], hybrid: ['🌐 FAQ + Web','src-rag'], web: ['🌐 Web','src-rag'] };
      const [label, cls] = labels[source] || ['📋 FAQ','src-faq'];
      b.className = 'src-badge ' + cls;
      b.textContent = label;
      row.appendChild(b);
    }
    if (row.children.length) div.appendChild(row);
  }
  chat.appendChild(div);
  chat.scrollTop = chat.scrollHeight;
  return div;
}

function showTyping() {
  const d = document.createElement('div');
  d.className = 'bubble bot typing';
  d.innerHTML = '<span></span><span></span><span></span>';
  chat.appendChild(d);
  chat.scrollTop = chat.scrollHeight;
  return d;
}

async function send(text) {
  text = (text || input.value).trim();
  if (!text) return;
  input.value = '';
  addMsg(text, 'user');
  const t = showTyping();
  try {
    const r = await fetch('/chat', {
      method: 'POST',
      headers: {'Content-Type':'application/json'},
      body: JSON.stringify({ message: text, context: { lastFaqId } })
    });
    const d = await r.json();
    t.remove();
    if (d.faq) lastFaqId = d.faq.id;
    addMsg(d.reply, 'bot', d.faq ? d.faq.q : null, d.source);
  } catch {
    t.remove();
    addMsg('Sorry, something went wrong. Please try again.', 'bot');
  }
}

form.addEventListener('submit', () => send());
input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } });

addMsg('Hello! I\\'m the KabadCart assistant. Ask me anything about scrap pickup, pricing, payment, e-waste, or vehicle scrapping.', 'bot');
</script>
</body>
</html>`;

// ─── HTTP SERVER ──────────────────────────────────────────────────────────────
const server = http.createServer((req, res) => {
  const url = req.url.split('?')[0];

  if (req.method === 'GET' && url === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
    return res.end(HTML);
  }

  if (req.method === 'POST' && url === '/chat') {
    let body = '';
    req.on('data', chunk => {
      body += chunk;
      if (body.length > 2000) req.destroy(); // guard against large payloads
    });
    req.on('end', () => { (async () => {
      res.setHeader('Content-Type', 'application/json');
      try {
        const { message, context } = JSON.parse(body);
        if (typeof message !== 'string') throw new Error('bad input');
        // Sanitize → fix typos → normalise whitespace
        const msg        = correctTypos(sanitize(message)).trim().slice(0, 300);
        const lastFaqId  = (context && typeof context.lastFaqId === 'number') ? context.lastFaqId : null;

        // Greeting
        if (msg && GREETING.has(tokenize(msg)[0])) {
          res.writeHead(200);
          return res.end(JSON.stringify({
            reply: "Hello! How can I help you today? You can ask me about booking a scrap pickup, pricing, payment, e-waste, paper/metal recycling, or vehicle scrapping.",
            faq: null
          }));
        }

        if (!msg) {
          res.writeHead(200);
          return res.end(JSON.stringify({ reply: "Please type a question about KabadCart's services.", faq: null }));
        }

        // Intent detection (runs before BM25)
        const intent = detectIntent(msg);
        if (intent?.type === 'identity') {
          res.writeHead(200);
          return res.end(JSON.stringify({
            reply: "I'm the KabadCart Assistant — a chatbot here to help you with scrap pickup bookings, recycling queries, pricing, e-waste disposal, and vehicle scrapping. I'm not a human, but I'll do my best to answer your questions! How can I help you today?",
            faq: null, source: 'intent',
          }));
        }
        if (intent?.type === 'category') {
          res.writeHead(200);
          return res.end(JSON.stringify({ reply: CATEGORIES_REPLY, faq: null, source: 'intent' }));
        }
        if (intent?.type === 'services') {
          res.writeHead(200);
          return res.end(JSON.stringify({ reply: SERVICES_REPLY, faq: null, source: 'intent' }));
        }
        if (intent?.type === 'more') {
          res.writeHead(200);
          return res.end(JSON.stringify({ reply: relatedReply(lastFaqId), faq: null, source: 'intent' }));
        }
        if (intent?.type === 'price') {
          const ratesFaq = FAQS.find(f => f.id === 13); // "Where can I see KabadCart's latest scrap rates?"
          const webSnippets = rag.searchWeb(msg, 3);
          const priceSnippet = webSnippets.find(s => /\d/.test(s) && /(kg|per|₹|rs\.?|rate|price)/i.test(s));
          let reply = ratesFaq.a;
          if (priceSnippet) reply += `\n\nFrom kabadcart.com: ${priceSnippet}`;
          reply += '\n\nFor today\'s live rates, visit: https://kabadcart.com';
          res.writeHead(200);
          return res.end(JSON.stringify({
            reply,
            faq: { id: ratesFaq.id, q: ratesFaq.q, section: ratesFaq.s },
            source: webSnippets.length ? 'hybrid' : 'faq',
          }));
        }

        const { faq, score, qscore } = findMatch(msg);

        // High-confidence FAQ hit → return immediately (question text matches query well)
        if (faq && qscore >= HIGH_CONFIDENCE) {
          res.writeHead(200);
          return res.end(JSON.stringify({
            reply:  faq.a,
            faq:    { id: faq.id, q: faq.q, section: faq.s },
            source: 'faq',
          }));
        }

        // Low/medium confidence → hybrid: FAQ partial match + website snippets
        {
          const webSnippets = rag.searchWeb(msg, 4);
          const result = rag.hybridAnswer(faq || null, qscore, webSnippets);
          if (result) {
            res.writeHead(200);
            return res.end(JSON.stringify({
              reply:  result.reply,
              faq:    faq ? { id: faq.id, q: faq.q, section: faq.s } : null,
              source: result.source,
            }));
          }
        }

        // Nothing found — if the query is material/acceptance related, show categories
        const materialRE = /\b(accept|recycle|collect|buy|sell|scrap|waste|material|paper|metal|plastic|glass|iron|copper|alumin|ewaste|e-waste)\b/i;
        res.writeHead(200);
        res.end(JSON.stringify({
          reply: materialRE.test(msg)
            ? CATEGORIES_REPLY + '\n\nFor specific queries, visit https://kabadcart.com'
            : 'I couldn\'t find a specific answer to that. For accurate, up-to-date information please visit https://kabadcart.com — or ask me about booking a pickup, scrap rates, payment, e-waste, or vehicle scrapping.',
          faq:    null,
          source: 'fallback',
        }));
      } catch (e) {
        if (!res.headersSent) {
          res.writeHead(400);
          res.end(JSON.stringify({ error: 'Invalid request' }));
        }
      }
    })(); });
    return;
  }

  if (req.method === 'GET' && url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ status: 'ok', faqs: N }));
  }

  res.writeHead(404);
  res.end();
});

server.on('error', e => {
  if (e.code === 'EADDRINUSE') {
    console.error(`\n  Port ${PORT} is already in use.\n  Run: kill $(lsof -ti:${PORT})\n  Then restart the server.\n`);
  }
  throw e;
});

server.listen(PORT, HOST, () => {
  console.log(`KabadCart chatbot  →  http://localhost:${PORT}`);
  const faqAnswers = FAQS.map(f => f.a);
  rag.init(faqAnswers).then(() => console.log('[rag] website index ready')).catch(e => console.error('[rag]', e.message));
});
