// Festivals and special days for planning topical client content: Dec 2026 and all of 2027.
// Entries marked `check` follow the lunar or sighting calendar, or published dates differ,
// so they should be confirmed before anything is scheduled against them.

export const SECTORS = [
  ["ALL", "Every brand"],
  ["FOOD", "Food & beverage"],
  ["BEAUTY", "Beauty & skincare"],
  ["HEALTH", "Health & wellness"],
  ["FITNESS", "Fitness & sport"],
  ["FASHION", "Fashion & textile"],
  ["JEWELLERY", "Jewellery"],
  ["HOME", "Home & real estate"],
  ["EDUCATION", "Education"],
  ["TECH", "Technology"],
  ["FINANCE", "Finance"],
  ["TRAVEL", "Travel & hospitality"],
  ["AUTO", "Automobile"],
  ["KIDS", "Kids & parenting"],
  ["BUSINESS", "Business & industry"],
] as const;

export const SECTOR_LABEL: Record<string, string> = Object.fromEntries(SECTORS);
export const KINDS = [["FESTIVAL", "Festival"], ["NATIONAL", "National day"], ["OBSERVANCE", "Special day"]] as const;
export const KIND_NAME: Record<string, string> = Object.fromEntries(KINDS);

/** Raise this when days are added below, so installations pick up the new ones. */
export const DAYS_LIST_VERSION = 1;

type Kind = "F" | "N" | "D";
type Row = [date: string, name: string, kind: Kind, sectors: string, idea: string, check?: 1];

// Same date every year: [MM-DD, name, kind, sectors, content angle].
const FIXED: Row[] = [
  ["01-01", "New Year's Day", "D", "ALL", "Wishes, resolutions, or what the brand is promising this year"],
  ["01-04", "World Braille Day", "D", "EDUCATION", "Accessibility: how the brand includes everyone"],
  ["01-09", "Pravasi Bharatiya Divas", "N", "TRAVEL,BUSINESS", "Celebrate customers and families abroad"],
  ["01-10", "World Hindi Day", "D", "EDUCATION", "A Hindi wordplay or brand line"],
  ["01-12", "National Youth Day", "D", "EDUCATION,FITNESS", "Stories of young customers or team members"],
  ["01-15", "Army Day", "N", "ALL", "A simple salute, without selling"],
  ["01-16", "National Startup Day", "D", "BUSINESS,TECH", "Founder story: how it began"],
  ["01-24", "National Girl Child Day", "D", "KIDS,EDUCATION", "Her ambitions, in her words"],
  ["01-24", "International Day of Education", "D", "EDUCATION", "One thing the brand can teach its audience"],
  ["01-25", "National Tourism Day", "D", "TRAVEL", "Local places worth a visit"],
  ["01-26", "Republic Day", "N", "ALL", "Tricolour creative, made in India stories"],
  ["01-28", "Data Privacy Day", "D", "TECH,FINANCE", "Three habits that keep customers safe"],
  ["02-02", "World Wetlands Day", "D", "TRAVEL", "Nature near us and how to protect it"],
  ["02-04", "World Cancer Day", "D", "HEALTH", "Screening reminders from a qualified voice"],
  ["02-07", "Rose Day (Valentine's week begins)", "D", "ALL", "Start a seven-day gifting series"],
  ["02-09", "Chocolate Day", "D", "FOOD", "Sweet pairings or a limited treat"],
  ["02-11", "International Day of Women and Girls in Science", "D", "EDUCATION,TECH", "Women behind the product"],
  ["02-13", "World Radio Day", "D", "TECH", "Throwback: ads and jingles we remember"],
  ["02-14", "Valentine's Day", "D", "ALL", "Gifting, couples, or self-love"],
  ["02-21", "International Mother Language Day", "D", "EDUCATION", "A post in Gujarati or the audience's own language"],
  ["02-28", "National Science Day", "D", "TECH,EDUCATION,BUSINESS", "The science behind a product, simply"],
  ["03-03", "World Wildlife Day", "D", "TRAVEL,KIDS", "Wildlife facts or a responsible travel tip"],
  ["03-04", "National Safety Day", "D", "BUSINESS,AUTO", "Safety checks on the shop floor or the road"],
  ["03-08", "International Women's Day", "D", "ALL", "Real women from the team and customers, beyond discounts"],
  ["03-15", "World Consumer Rights Day", "D", "FINANCE,BUSINESS", "The promise to customers: warranty, returns, honesty"],
  ["03-20", "International Day of Happiness", "D", "ALL", "Moments that make customers smile"],
  ["03-20", "World Sparrow Day", "D", "HOME", "Make homes and gardens bird friendly"],
  ["03-21", "World Poetry Day", "D", "EDUCATION", "A short brand poem or audience contest"],
  ["03-22", "World Water Day", "D", "ALL", "One concrete way the brand saves water"],
  ["03-27", "World Theatre Day", "D", "EDUCATION", "Behind the scenes, staged"],
  ["04-01", "April Fools' Day", "D", "ALL", "A harmless fake launch, revealed the same day"],
  ["04-01", "New financial year begins", "D", "FINANCE,BUSINESS", "Money checklist or goals for the year"],
  ["04-02", "World Autism Awareness Day", "D", "KIDS,HEALTH", "Understanding and inclusion"],
  ["04-07", "World Health Day", "D", "HEALTH,FITNESS,FOOD", "One small healthy habit, shown by the team"],
  ["04-10", "Siblings Day", "D", "KIDS,FASHION", "Sibling pairs and shared memories"],
  ["04-14", "Ambedkar Jayanti", "N", "ALL", "A respectful tribute on equality"],
  ["04-18", "World Heritage Day", "D", "TRAVEL,HOME", "Surat's and Gujarat's architecture and craft"],
  ["04-21", "World Creativity and Innovation Day", "D", "TECH,BUSINESS", "How an idea became a product"],
  ["04-22", "Earth Day", "D", "ALL", "A measurable green step, not just a green graphic"],
  ["04-23", "World Book Day", "D", "EDUCATION,KIDS", "Reading list from the founder or team"],
  ["04-26", "World Intellectual Property Day", "D", "BUSINESS,TECH", "What makes the design original"],
  ["04-29", "International Dance Day", "D", "FITNESS,FASHION", "Team or customer dance reel"],
  ["05-01", "Gujarat Day / Labour Day", "D", "ALL", "Thank the people who make the product; Gujarati pride"],
  ["05-08", "World Red Cross Day", "D", "HEALTH", "First aid basics or a donation drive"],
  ["05-11", "National Technology Day", "D", "TECH,BUSINESS", "Technology that changed how the work is done"],
  ["05-12", "International Nurses Day", "D", "HEALTH", "Thank-you stories from patients"],
  ["05-15", "International Day of Families", "D", "KIDS,HOME,TRAVEL", "Family moments around the product"],
  ["05-18", "International Museum Day", "D", "TRAVEL,EDUCATION", "The brand's archive: first logo, first product"],
  ["05-21", "International Tea Day", "D", "FOOD", "Chai rituals, polls on how people take it"],
  ["05-31", "World No Tobacco Day", "D", "HEALTH,FITNESS", "Support for quitting"],
  ["06-01", "World Milk Day", "D", "FOOD,KIDS", "Recipes or where ingredients come from"],
  ["06-03", "World Bicycle Day", "D", "FITNESS,AUTO", "Ride to work challenge"],
  ["06-05", "World Environment Day", "D", "ALL", "Packaging, waste or planting commitments with proof"],
  ["06-07", "World Food Safety Day", "D", "FOOD", "Kitchen and quality checks on camera"],
  ["06-08", "World Oceans Day", "D", "TRAVEL", "Plastic-free choices"],
  ["06-14", "World Blood Donor Day", "D", "HEALTH", "Donation camp or myths answered"],
  ["06-21", "International Yoga Day", "D", "HEALTH,FITNESS,BEAUTY", "A five-minute routine at the workplace"],
  ["06-21", "World Music Day", "D", "ALL", "The brand playlist"],
  ["06-27", "MSME Day", "D", "BUSINESS,FINANCE", "The small business behind the brand"],
  ["06-30", "Social Media Day", "D", "TECH,BUSINESS", "Favourite comments and community moments"],
  ["07-01", "Doctors' Day", "D", "HEALTH", "Meet the doctors, thank them"],
  ["07-01", "Chartered Accountants Day", "D", "FINANCE", "Thank the finance minds; one tax tip"],
  ["07-07", "World Chocolate Day", "D", "FOOD", "Chocolate special or taste test"],
  ["07-11", "World Population Day", "D", "EDUCATION", "A data story relevant to the audience"],
  ["07-15", "World Youth Skills Day", "D", "EDUCATION,BUSINESS", "Skills the team is learning"],
  ["07-17", "World Emoji Day", "D", "ALL", "Guess the product from emojis"],
  ["07-20", "International Chess Day", "D", "EDUCATION,KIDS", "Strategy lessons"],
  ["07-26", "Kargil Vijay Diwas", "N", "ALL", "A simple tribute, without selling"],
  ["07-28", "World Nature Conservation Day", "D", "TRAVEL,HOME", "Natural materials and their care"],
  ["07-28", "World Hepatitis Day", "D", "HEALTH", "Testing and vaccination awareness"],
  ["07-29", "International Tiger Day", "D", "TRAVEL,KIDS", "Wildlife facts for young audiences"],
  ["08-01", "World Breastfeeding Week begins", "D", "KIDS,HEALTH", "Support for new mothers"],
  ["08-07", "National Handloom Day", "N", "FASHION,HOME", "Weavers, looms and the making of a fabric"],
  ["08-12", "International Youth Day", "D", "EDUCATION", "Takeover by the youngest team member"],
  ["08-15", "Independence Day", "N", "ALL", "Freedom stories and made in India"],
  ["08-19", "World Photography Day", "D", "ALL", "Best customer photos, or the shoot behind the shot"],
  ["08-19", "World Humanitarian Day", "D", "HEALTH", "Causes the brand supports"],
  ["08-21", "World Entrepreneurs' Day", "D", "BUSINESS", "Lessons from the founder"],
  ["08-26", "International Dog Day", "D", "HOME", "Pets of the team and customers"],
  ["08-26", "Women's Equality Day", "D", "ALL", "Women leading in the business"],
  ["08-29", "National Sports Day", "N", "FITNESS", "Team sports reel or athlete story"],
  ["09-02", "World Coconut Day", "D", "FOOD,BEAUTY", "Coconut in recipes and care routines"],
  ["09-05", "Teachers' Day", "D", "EDUCATION,ALL", "Who taught us the craft"],
  ["09-08", "International Literacy Day", "D", "EDUCATION", "Explain one industry term simply"],
  ["09-08", "World Physiotherapy Day", "D", "HEALTH,FITNESS", "Posture and stretch tips"],
  ["09-10", "World Suicide Prevention Day", "D", "HEALTH", "Helpline details, handled with care; no promotion"],
  ["09-14", "Hindi Diwas", "N", "EDUCATION", "A Hindi campaign line"],
  ["09-15", "Engineers' Day", "D", "TECH,BUSINESS,HOME", "Engineering inside the product"],
  ["09-16", "World Ozone Day", "D", "HOME,AUTO", "Efficient appliances and habits"],
  ["09-21", "International Day of Peace", "D", "ALL", "A quiet, calm creative"],
  ["09-21", "World Alzheimer's Day", "D", "HEALTH", "Early signs and family support"],
  ["09-25", "World Pharmacists Day", "D", "HEALTH", "Safe medicine habits"],
  ["09-27", "World Tourism Day", "D", "TRAVEL", "Itineraries and hidden spots"],
  ["09-29", "World Heart Day", "D", "HEALTH,FITNESS,FOOD", "Heart-friendly swaps and checks"],
  ["10-01", "International Coffee Day", "D", "FOOD", "Brew stories, free refill or poll"],
  ["10-01", "International Day of Older Persons", "D", "HEALTH,HOME", "Grandparents and the brand"],
  ["10-02", "Gandhi Jayanti", "N", "ALL", "A value in practice: cleanliness, khadi, honesty"],
  ["10-04", "World Animal Day", "D", "KIDS", "Kindness to animals"],
  ["10-05", "World Teachers' Day", "D", "EDUCATION", "Faculty spotlight"],
  ["10-08", "Indian Air Force Day", "N", "ALL", "A simple salute"],
  ["10-09", "World Post Day", "D", "BUSINESS", "How an order travels to the customer"],
  ["10-10", "World Mental Health Day", "D", "HEALTH,ALL", "How the team looks after each other"],
  ["10-11", "International Day of the Girl Child", "D", "KIDS,EDUCATION", "Girls' dreams, in their words"],
  ["10-15", "Global Handwashing Day", "D", "HEALTH,BEAUTY,KIDS", "Hygiene made fun"],
  ["10-16", "World Food Day", "D", "FOOD", "Zero-waste recipes or food donation"],
  ["10-29", "World Stroke Day", "D", "HEALTH", "Warning signs everyone should know"],
  ["10-31", "Halloween", "D", "FOOD,KIDS,FASHION", "Costumes, themed menu or packaging"],
  ["10-31", "Sardar Patel Jayanti", "N", "ALL", "Unity Day tribute with a Gujarat connection"],
  ["11-07", "National Cancer Awareness Day", "D", "HEALTH", "Screening camp or survivor story"],
  ["11-10", "World Science Day", "D", "TECH,EDUCATION", "Myth against fact"],
  ["11-11", "National Education Day", "N", "EDUCATION", "Student outcomes and stories"],
  ["11-14", "Children's Day", "D", "KIDS,ALL", "Team childhood photos, or kids reviewing the product"],
  ["11-14", "World Diabetes Day", "D", "HEALTH,FOOD,FITNESS", "Sugar-smart choices from a qualified voice"],
  ["11-19", "International Men's Day", "D", "ALL", "Men's health and honest conversations"],
  ["11-19", "World Toilet Day", "D", "HOME", "Sanitation and bathroom design"],
  ["11-21", "World Television Day", "D", "TECH", "Ads that became classics"],
  ["11-26", "Constitution Day", "N", "ALL", "A line from the Preamble"],
  ["11-26", "National Milk Day", "N", "FOOD", "Dairy farmers and freshness"],
  ["11-30", "Computer Security Day", "D", "TECH,FINANCE", "Password and fraud warnings"],
  ["12-01", "World AIDS Day", "D", "HEALTH", "Facts against stigma"],
  ["12-02", "National Pollution Control Day", "N", "AUTO,BUSINESS,HOME", "Cleaner processes in the business"],
  ["12-03", "International Day of Persons with Disabilities", "D", "ALL", "Accessible products and spaces"],
  ["12-04", "Navy Day", "N", "ALL", "A simple salute"],
  ["12-05", "World Soil Day", "D", "FOOD,HOME", "Farm to product"],
  ["12-07", "Armed Forces Flag Day", "N", "ALL", "Contribute and say so simply"],
  ["12-10", "Human Rights Day", "D", "ALL", "Dignity at work"],
  ["12-11", "International Mountain Day", "D", "TRAVEL,FITNESS", "Treks and winter getaways"],
  ["12-14", "National Energy Conservation Day", "N", "HOME,AUTO,BUSINESS", "Power-saving tips"],
  ["12-16", "Vijay Diwas", "N", "ALL", "A simple tribute"],
  ["12-22", "National Mathematics Day", "D", "EDUCATION,FINANCE", "A puzzle in the stories"],
  ["12-23", "Farmers' Day (Kisan Diwas)", "N", "FOOD,BUSINESS", "Meet a supplier from the field"],
  ["12-24", "National Consumer Day", "N", "BUSINESS,FINANCE", "Know your rights, and our promise"],
  ["12-25", "Christmas", "F", "ALL", "Festive offers, team celebration, gift guide"],
  ["12-31", "New Year's Eve", "D", "ALL", "Year in review"],
];

// Days that move each year, as they fall in 2027.
const MOVING_2027: Row[] = [
  ["2027-02-09", "Safer Internet Day", "D", "TECH,KIDS", "Online safety for families"],
  ["2027-03-11", "World Kidney Day", "D", "HEALTH,FOOD", "Hydration and check-ups"],
  ["2027-03-26", "Good Friday", "F", "ALL", "A quiet, respectful message; no offers"],
  ["2027-03-28", "Easter", "F", "FOOD,KIDS", "Egg hunts and spring menus"],
  ["2027-05-02", "World Laughter Day", "D", "ALL", "Bloopers reel"],
  ["2027-05-04", "World Asthma Day", "D", "HEALTH", "Triggers at home and how to reduce them"],
  ["2027-05-09", "Mother's Day", "D", "ALL", "Mothers of the team and customers"],
  ["2027-06-20", "Father's Day", "D", "ALL", "What fathers taught us"],
  ["2027-08-01", "Friendship Day", "D", "ALL", "Tag-a-friend, duo offers"],
  ["2027-09-26", "Daughters' Day", "D", "KIDS,JEWELLERY,FASHION", "Letters to daughters, gifting"],
  ["2027-10-01", "World Smile Day", "D", "HEALTH,BEAUTY", "Smiles from behind the counter"],
  ["2027-10-04", "World Habitat Day", "D", "HOME", "What makes a good home"],
  ["2027-10-14", "World Sight Day", "D", "HEALTH", "Screen breaks and eye checks"],
  ["2027-11-11", "World Quality Day", "D", "BUSINESS", "The quality check nobody sees"],
  ["2027-11-25", "Thanksgiving", "D", "FOOD,TRAVEL", "Gratitude to customers"],
  ["2027-11-26", "Black Friday", "D", "FASHION,TECH,BEAUTY,HOME", "Countdown and early access"],
  ["2027-11-29", "Cyber Monday", "D", "TECH,FASHION", "Online-only offer"],
];

// Festivals that follow the lunar or sighting calendar in 2027.
const LUNAR_2027: Row[] = [
  ["2027-01-14", "Makar Sankranti / Uttarayan", "F", "ALL", "Kites over Surat, undhiyu, terrace reels", 1],
  ["2027-02-06", "Chinese New Year", "F", "FOOD,TRAVEL", "Themed menu or lucky offers", 1],
  ["2027-02-11", "Vasant Panchami", "F", "EDUCATION,FASHION", "Yellow styling, Saraswati puja, new learning", 1],
  ["2027-03-06", "Maha Shivratri", "F", "ALL", "Devotional greeting, fasting foods", 1],
  ["2027-03-10", "Eid al-Fitr", "F", "ALL", "Eid greetings, sewaiyan, festive wear", 1],
  ["2027-03-21", "Holika Dahan", "F", "ALL", "Letting go of the old", 1],
  ["2027-03-22", "Holi", "F", "ALL", "Colour play, skin and hair care, thandai", 1],
  ["2027-04-07", "Gudi Padwa / Ugadi / Chaitra Navratri begins", "F", "ALL", "New beginnings and launches", 1],
  ["2027-04-14", "Baisakhi", "F", "FOOD,FASHION", "Harvest colours", 1],
  ["2027-04-15", "Ram Navami", "F", "ALL", "Devotional greeting", 1],
  ["2027-04-19", "Mahavir Jayanti", "F", "ALL", "Non-violence and simplicity", 1],
  ["2027-04-20", "Hanuman Jayanti", "F", "FITNESS", "Strength and devotion", 1],
  ["2027-05-09", "Akshaya Tritiya", "F", "JEWELLERY,HOME,FINANCE,AUTO", "Auspicious buying: bookings and collections", 1],
  ["2027-05-17", "Eid al-Adha (Bakrid)", "F", "ALL", "A warm greeting centred on sharing", 1],
  ["2027-05-20", "Buddha Purnima", "F", "HEALTH", "Mindfulness", 1],
  ["2027-06-16", "Muharram (Ashura)", "F", "ALL", "A day of mourning: pause promotional posts", 1],
  ["2027-07-05", "Rath Yatra", "F", "ALL", "Community and procession moments", 1],
  ["2027-07-18", "Guru Purnima", "F", "EDUCATION,ALL", "Thank a mentor", 1],
  ["2027-08-06", "Nag Panchami", "F", "ALL", "Traditional greeting", 1],
  ["2027-08-15", "Parsi New Year (Navroz)", "F", "ALL", "Surat's Parsi food and warmth", 1],
  ["2027-08-15", "Eid-e-Milad", "F", "ALL", "A respectful greeting", 1],
  ["2027-08-17", "Raksha Bandhan", "F", "ALL", "Sibling gifting, delivery cut-off dates", 1],
  ["2027-08-25", "Janmashtami", "F", "ALL", "Matki, little Krishnas, sweets", 1],
  ["2027-09-03", "Hartalika Teej", "F", "FASHION,JEWELLERY,BEAUTY", "Festive looks and mehendi", 1],
  ["2027-09-04", "Ganesh Chaturthi", "F", "ALL", "Eco-friendly Ganesha, modak, new beginnings", 1],
  ["2027-09-04", "Samvatsari (Paryushan ends)", "F", "ALL", "Micchami Dukkadam", 1],
  ["2027-09-12", "Onam", "F", "FOOD,TRAVEL", "Sadya and pookalam", 1],
  ["2027-09-14", "Anant Chaturdashi (Ganesh Visarjan)", "F", "ALL", "Farewell and a clean-up pledge", 1],
  ["2027-09-30", "Navratri begins", "F", "ALL", "Nine-day colour series, garba looks, fasting menu", 1],
  ["2027-10-09", "Dussehra", "F", "ALL", "Good over evil, fafda jalebi, vehicle offers", 1],
  ["2027-10-15", "Sharad Purnima", "F", "FOOD", "Doodh pauva under the moon", 1],
  ["2027-10-18", "Karwa Chauth", "F", "FASHION,JEWELLERY,BEAUTY", "Gifting and getting ready", 1],
  ["2027-10-27", "Dhanteras", "F", "JEWELLERY,HOME,FINANCE,AUTO,TECH", "Auspicious purchases", 1],
  ["2027-10-28", "Kali Chaudas", "F", "BEAUTY", "Ubtan and festive glow", 1],
  ["2027-10-29", "Diwali", "F", "ALL", "Greetings, gift hampers, lights, safety", 1],
  ["2027-10-30", "Gujarati New Year (Bestu Varas)", "F", "ALL", "Saal Mubarak greeting", 1],
  ["2027-10-31", "Bhai Beej", "F", "ALL", "Sibling stories", 1],
  ["2027-11-04", "Chhath Puja", "F", "ALL", "Sunset offerings and greeting", 1],
  ["2027-11-11", "Tulsi Vivah (wedding season opens)", "F", "JEWELLERY,FASHION,TRAVEL,BEAUTY", "Wedding collections and packages", 1],
  ["2027-11-14", "Guru Nanak Jayanti / Dev Diwali", "F", "ALL", "Light and service", 1],
];

const KIND = { F: "FESTIVAL", N: "NATIONAL", D: "OBSERVANCE" } as const;

/** The built-in list from December 2026 to the end of 2027. */
export function standardDays() {
  const fixed = ["2026", "2027"].flatMap((year) => FIXED.filter(([d]) => year === "2027" || d.startsWith("12-")).map(([d, ...rest]) => [`${year}-${d}`, ...rest] as Row));
  return [...fixed, ...MOVING_2027, ...LUNAR_2027].map(([date, name, kind, sectors, idea, check]) => ({
    date: new Date(date),
    name,
    kind: KIND[kind],
    sectors: `,${sectors},`,
    note: idea,
    check: Boolean(check),
  }));
}

export const sectorList = (value: string | null) => (value ?? "").split(",").filter(Boolean);

const INDUSTRY_WORDS: [string, RegExp][] = [
  ["FOOD", /food|restaurant|caf[eé]|bever|bakery|sweet|dairy|eat/i],
  ["BEAUTY", /beauty|skin|cosmetic|salon|spa\b|hair/i],
  ["HEALTH", /health|hospital|clinic|pharma|wellness|dental|medic/i],
  ["FITNESS", /fitness|gym|yoga|sport/i],
  ["FASHION", /fashion|apparel|textile|cloth|garment|saree|boutique/i],
  ["JEWELLERY", /jewel|diamond|gold/i],
  ["HOME", /real ?estate|realty|construction|builder|interior|furniture|home|architect/i],
  ["EDUCATION", /educat|school|college|coaching|institute|academy|learning/i],
  ["TECH", /tech|software|\bit\b|saas|electronic|digital/i],
  ["FINANCE", /financ|bank|insur|invest|account/i],
  ["TRAVEL", /travel|tour|hotel|hospitality|resort/i],
  ["AUTO", /auto|\bcars?\b|vehicle|motor/i],
  ["KIDS", /kid|child|toy|baby|parent/i],
  ["BUSINESS", /manufactur|industr|b2b|consult|chemical|engineering|export/i],
];

/** Sectors suggested by what a client's record says their industry is. */
export function sectorsForIndustry(industry: string | null) {
  return industry ? INDUSTRY_WORDS.filter(([, words]) => words.test(industry)).map(([sector]) => sector) : [];
}

/** Whether a day suits a brand in these sectors. Days added without a sector suit everyone. */
export function suits(day: { sectors: string | null }, sectors: string[]) {
  const own = sectorList(day.sectors);
  return !own.length || own.includes("ALL") || own.some((s) => sectors.includes(s));
}

/** The shorter set shown on the content calendar, so the month stays readable. */
export function onCalendar(day: { kind: string; sectors: string | null }, clientSectors?: string[]) {
  if (day.kind !== "OBSERVANCE") return true;
  return clientSectors ? suits(day, clientSectors) : suits(day, []);
}
