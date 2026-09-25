// Realistic Australian demo content for two industries. Used by the seed generator
// and by the Simulate handlers, so simulated events feel consistent with seeded data.

export type Industry = 'dental' | 'solar'

export const FIRST_NAMES = [
  'Olivia', 'Jack', 'Charlotte', 'Noah', 'Amelia', 'William', 'Isla', 'Oliver', 'Mia', 'Leo',
  'Ava', 'Henry', 'Grace', 'Lucas', 'Zoe', 'Thomas', 'Chloe', 'Ethan', 'Ruby', 'James',
  'Priya', 'Arjun', 'Mei', 'Wei', 'Aisha', 'Omar', 'Sofia', 'Mateo', 'Hannah', 'Liam',
  'Sienna', 'Harrison', 'Matilda', 'Cooper', 'Evie', 'Archer', 'Harper', 'Hudson', 'Ivy', 'Riley',
  'Nguyen', 'Tahlia', 'Kai', 'Layla', 'Rahul', 'Fatima', 'Declan', 'Georgia', 'Finn', 'Maya',
] as const

export const LAST_NAMES = [
  'Smith', 'Nguyen', 'Williams', 'Brown', 'Wilson', 'Taylor', 'Johnson', 'White', 'Martin', 'Anderson',
  'Thompson', 'Walker', 'Harris', 'Lee', 'Ryan', 'Robinson', 'Kelly', 'King', 'Patel', 'Singh',
  'Chen', 'Wang', 'Kumar', 'Rossi', 'Papadopoulos', 'O’Brien', 'Murphy', 'Campbell', 'Mitchell', 'Hughes',
  'Rahman', 'Hossain', 'Khan', 'Tran', 'Le', 'Evans', 'Scott', 'Young', 'Wright', 'Green',
] as const

export const COMPANIES = ['Bondi Bakehouse', 'Northside Physio', 'Southbank Legal', 'Peak Fitness', 'Harbourview Realty', 'Blue Gum Cafe', 'Coastal Plumbing', 'Metro Accounting', 'Sunrise Childcare', 'Urban Florist']

export const INDUSTRY_CITIES: Record<Industry, string[]> = {
  dental: ['Surry Hills', 'Bondi', 'Newtown', 'Parramatta', 'Chatswood', 'Manly', 'Randwick', 'Mosman', 'Glebe', 'Balmain'],
  solar: ['Brisbane City', 'Chermside', 'Carindale', 'Indooroopilly', 'Logan', 'Redcliffe', 'Ipswich', 'Springfield', 'Caboolture', 'Wynnum'],
}

export interface ConversationScript {
  topic: string
  lines: { from: 'contact' | 'ai' | 'human'; text: string }[]
  tags: string[]
}

export const SCRIPTS: Record<Industry, ConversationScript[]> = {
  dental: [
    {
      topic: 'Teeth whitening price',
      tags: ['whitening', 'pricing'],
      lines: [
        { from: 'contact', text: 'Hi! How much is teeth whitening?' },
        { from: 'ai', text: 'Hi there! In-chair Zoom whitening is $690 and take-home kits are $395. Both include a free consultation. Would you like to book one?' },
        { from: 'contact', text: 'Yes please, do you have anything Saturday?' },
        { from: 'ai', text: 'We have 9:30am or 11:15am this Saturday at Surry Hills. Which suits you best?' },
        { from: 'contact', text: '11:15 works 👍' },
        { from: 'ai', text: 'Booked! You’ll get an SMS confirmation shortly. See you Saturday at 11:15am. 😊' },
      ],
    },
    {
      topic: 'Emergency toothache',
      tags: ['emergency'],
      lines: [
        { from: 'contact', text: 'I have a really bad toothache, can someone see me today??' },
        { from: 'ai', text: 'I’m sorry you’re in pain. We keep emergency slots every day. Let me connect you with our reception team so they can fit you in.' },
        { from: 'human', text: 'Hi, this is Sarah from reception. We can see you at 2:40pm today with Dr Patel. Does that work?' },
        { from: 'contact', text: 'Yes thank you so much' },
      ],
    },
    {
      topic: 'Invisalign enquiry',
      tags: ['invisalign', 'lead'],
      lines: [
        { from: 'contact', text: 'Do you do Invisalign? And do you have payment plans?' },
        { from: 'ai', text: 'We do! Invisalign starts from $4,900 and we offer interest-free payment plans from $49 a week. Are you a new patient with us?' },
        { from: 'contact', text: 'Yes new. What does the consult involve?' },
        { from: 'ai', text: 'Your free Invisalign consult includes a 3D iTero scan, a preview of your new smile and a personalised quote. It takes about 45 minutes.' },
      ],
    },
    {
      topic: 'Health fund question',
      tags: ['health-fund'],
      lines: [
        { from: 'contact', text: 'Are you preferred providers for Bupa?' },
        { from: 'ai', text: 'Yes, we’re a Bupa Members First provider and we have HICAPS on site, so you only pay the gap on the day.' },
        { from: 'contact', text: 'Great, what about Medibank?' },
      ],
    },
    {
      topic: 'Reschedule appointment',
      tags: ['reschedule'],
      lines: [
        { from: 'contact', text: 'I need to move my appointment on Thursday, something came up at work' },
        { from: 'ai', text: 'No problem at all. I can see openings on Friday at 8:00am or Monday at 4:30pm. Would either of those work?' },
        { from: 'contact', text: 'Can I talk to a real person please' },
      ],
    },
    {
      topic: 'Kids check-up',
      tags: ['kids', 'cdbs'],
      lines: [
        { from: 'contact', text: 'Do you bulk bill kids under the Child Dental Benefits Schedule?' },
        { from: 'ai', text: 'Yes! Eligible children get check-ups and cleans bulk billed under the CDBS. You just need your child’s Medicare card.' },
        { from: 'contact', text: 'Perfect, my son is 7' },
      ],
    },
    {
      topic: 'Complaint about wait time',
      tags: ['complaint'],
      lines: [
        { from: 'contact', text: 'I waited 40 minutes past my appointment time yesterday. Not happy.' },
        { from: 'ai', text: 'I’m really sorry about the wait — that’s not the experience we want for you. I’ve flagged this with our practice manager, who will reach out today.' },
        { from: 'human', text: 'Hi, it’s Mark, the practice manager. I apologise sincerely. We had an emergency run over. I’d like to offer a complimentary clean on your next visit.' },
      ],
    },
    {
      topic: 'Veneers cost',
      tags: ['veneers', 'lead', 'pricing'],
      lines: [
        { from: 'contact', text: 'How much are porcelain veneers per tooth?' },
        { from: 'ai', text: 'Porcelain veneers are from $1,450 per tooth, and composite veneers from $550. A smile design consult is $95, credited to your treatment.' },
      ],
    },
  ],
  solar: [
    {
      topic: 'Solar quote',
      tags: ['quote', 'lead'],
      lines: [
        { from: 'contact', text: 'Hi, I want a quote for solar on my house in Chermside' },
        { from: 'ai', text: 'Thanks for reaching out! To size your system, roughly how much is your quarterly power bill?' },
        { from: 'contact', text: 'About $650 a quarter' },
        { from: 'ai', text: 'A 6.6kW system would suit you well. After the STC rebate it’s around $5,490 fully installed. Would you like a free on-site assessment?' },
        { from: 'contact', text: 'Yes, what days do you have?' },
      ],
    },
    {
      topic: 'Battery add-on',
      tags: ['battery', 'lead'],
      lines: [
        { from: 'contact', text: 'I already have solar. Can you add a battery? Is there a rebate?' },
        { from: 'ai', text: 'Absolutely. We install Tesla Powerwall 3 and Sungrow batteries. The federal Cheaper Home Batteries rebate can reduce the cost by around 30%.' },
        { from: 'contact', text: 'How much for a Powerwall?' },
        { from: 'ai', text: 'Powerwall 3 is from $11,990 installed after the rebate. I can book a consultant to check your switchboard — would that help?' },
      ],
    },
    {
      topic: 'System not producing',
      tags: ['service', 'support'],
      lines: [
        { from: 'contact', text: 'My inverter is showing a red light and the app says zero production' },
        { from: 'ai', text: 'Sorry to hear that! Can you tell me the error code shown on the inverter screen?' },
        { from: 'contact', text: 'It says F28' },
        { from: 'ai', text: 'Thanks. That usually needs a technician. I’m handing you to our service team now.' },
        { from: 'human', text: 'Hi, Jess from service here. We’ll send a technician on Wednesday morning. It’s covered under warranty.' },
      ],
    },
    {
      topic: 'EV charger',
      tags: ['ev-charger'],
      lines: [
        { from: 'contact', text: 'Do you install EV chargers? I just got a Model Y' },
        { from: 'ai', text: 'Congrats on the new car! Yes, a 7kW home charger is from $1,690 installed. Would you like it to charge from your solar?' },
      ],
    },
    {
      topic: 'Finance options',
      tags: ['finance'],
      lines: [
        { from: 'contact', text: 'Is there any interest free finance?' },
        { from: 'ai', text: 'Yes — we offer 0% interest over 24 months through Brighte, subject to approval. Many customers find the savings cover the repayments.' },
        { from: 'contact', text: 'I want to speak with a person about this' },
      ],
    },
    {
      topic: 'Commercial solar',
      tags: ['commercial', 'lead'],
      lines: [
        { from: 'contact', text: 'We run a warehouse in Logan, 2,000sqm roof. Interested in commercial solar.' },
        { from: 'ai', text: 'That’s a great fit for a 60–100kW system. I’ll pass this to our commercial team for a detailed proposal.' },
      ],
    },
  ],
}

export const GENERIC_INBOUND: Record<Industry, string[]> = {
  dental: [
    'Hi, are you open on Sundays?',
    'Do you have parking near the clinic?',
    'How much is a check-up and clean?',
    'Can I book a wisdom tooth consult?',
    'Do you offer sleep dentistry?',
    'My crown fell out, can you help?',
    'Is the first visit free for new patients?',
    'What are your opening hours this week?',
  ],
  solar: [
    'How long does installation take?',
    'What panels do you use?',
    'Do you service the Gold Coast?',
    'Can you send me a quote by email?',
    'Is my roof suitable for solar? It’s tin and faces north-west',
    'What’s the warranty on the inverter?',
    'Do I need council approval?',
    'Can you clean my panels?',
  ],
}

export const COMMENTS: Record<Industry, Record<'positive' | 'neutral' | 'negative' | 'question' | 'lead', string[]>> = {
  dental: {
    positive: ['Best dentist in Sydney! Dr Patel is amazing 🙌', 'My kids actually love coming here 😂', 'So gentle, didn’t feel a thing!', 'Love my new smile, thank you team ❤️', 'Great service as always'],
    neutral: ['Is that the Surry Hills clinic?', 'Nice new fit-out', 'Tagging @jess_m', 'Saw this on the news', 'Interesting'],
    negative: ['Waited 45 minutes, not good enough', 'Way too expensive for a clean', 'Couldn’t get through on the phone all morning', 'Receptionist was rude to me'],
    question: ['Do you take Medibank?', 'What time do you close on Thursdays?', 'Is whitening safe for sensitive teeth?', 'Do you do payment plans?', 'Are you taking new patients?'],
    lead: ['How much for Invisalign? DM me', 'I need veneers, how do I book?', 'Can I get a quote for implants?', 'Interested in whitening for my wedding next month!'],
  },
  solar: {
    positive: ['Had these guys install ours last year, bills down 80% ☀️', 'Super professional team, highly recommend', 'Love the new battery, power bill is $0!', 'Great job on our install 👏'],
    neutral: ['Which inverter is that?', 'Nice roof', 'Where is this?', 'Sunny day for it'],
    negative: ['Still waiting on my rebate paperwork', 'Installer left a mess on my roof', 'Took 3 weeks to get a call back', 'Prices went up since my quote'],
    question: ['Do you install in Ipswich?', 'How long is the warranty?', 'Can you add panels to an existing system?', 'What size system for a family of 5?'],
    lead: ['How much for a 10kW system? DM please', 'Keen on a battery quote', 'Need solar for my new build in Springfield', 'Can someone call me about commercial solar?'],
  },
}

export const POST_CAPTIONS: Record<Industry, string[]> = {
  dental: [
    'Smile season is here! ☀️ Book your check-up and clean this month and get a free electric toothbrush. #HarbourSmile #SydneyDentist',
    'Meet Dr Priya Patel — 12 years of gentle, family-friendly dentistry. Say hi next time you visit! 👋',
    'Did you know? Flossing once a day reduces your risk of gum disease by up to 40%. 🦷',
    'Before ➡️ After: 6 months of Invisalign for our lovely patient Chloe. Swipe to see the transformation!',
    'We’re now open Saturdays 8am–2pm at Surry Hills. Book online in 60 seconds.',
    'Kids’ teeth matter! Eligible children can get bulk billed check-ups under the CDBS. 👧🧒',
    'Behind the scenes at our new Chatswood clinic — opening next month! 🎉',
    'Sensitive teeth? Here are 5 tips from our hygienists to help.',
    'Thank you for 500 five-star Google reviews! 🧡 We couldn’t do it without you.',
    'Whitening that lasts: our in-chair Zoom treatment takes just 90 minutes.',
  ],
  solar: [
    'Power bills got you down? A 6.6kW system can save the average Brisbane home $1,800 a year ☀️',
    'Another happy install in Carindale — 10kW Jinko panels + Sungrow inverter. ⚡',
    'Battery rebates are here! Save around 30% on home batteries. Ask us how.',
    'Meet the crew: our CEC-accredited installers have 50+ years of combined experience. 👷',
    'Tip: Clean panels produce up to 10% more power. Book your annual service today.',
    'EV + solar = free driving. We install home chargers that run on sunshine 🚗☀️',
    'Commercial solar for a Logan warehouse: 99kW system, 4-year payback.',
    'Winter doesn’t mean no solar! Here’s how your system performs in cooler months.',
  ],
}

export const KNOWLEDGE: Record<Industry, { type: 'faq' | 'service' | 'pricing' | 'area' | 'document' | 'url'; title: string; content: string }[]> = {
  dental: [
    { type: 'faq', title: 'Opening hours', content: 'We are open Monday to Friday 8am to 6pm, Thursday late until 8pm, and Saturday 8am to 2pm. We are closed on Sundays and public holidays.' },
    { type: 'faq', title: 'Health funds and HICAPS', content: 'We accept all major health funds and have HICAPS on site so you only pay the gap. We are preferred providers for Bupa and HCF.' },
    { type: 'faq', title: 'New patient check-up', content: 'A new patient check-up and clean is $249 including x-rays. With most extras cover you pay little or no gap.' },
    { type: 'faq', title: 'Emergency appointments', content: 'We keep emergency appointments free every day for toothaches, broken teeth and swelling. Call us or message us and we will fit you in the same day.' },
    { type: 'faq', title: 'Parking and location', content: 'Our Surry Hills clinic is at 120 Crown Street. There is 2-hour street parking and a Wilson car park 100 metres away on Foveaux Street.' },
    { type: 'faq', title: 'Payment plans', content: 'We offer interest-free payment plans through Afterpay and Humm for treatments over $500, with repayments from $49 a week.' },
    { type: 'service', title: 'Teeth whitening', content: 'In-chair Zoom whitening takes 90 minutes and costs $690. Take-home whitening kits with custom trays cost $395. Whitening is safe for most people; we check sensitivity first.' },
    { type: 'service', title: 'Invisalign clear aligners', content: 'Invisalign treatment starts from $4,900. The free consultation includes a 3D iTero scan and smile preview. Interest-free payment plans from $49 per week.' },
    { type: 'service', title: 'Porcelain veneers', content: 'Porcelain veneers start from $1,450 per tooth and composite veneers from $550 per tooth. A smile design consultation costs $95 and is credited to treatment.' },
    { type: 'service', title: 'Children’s dentistry (CDBS)', content: 'Eligible children aged 0 to 17 can receive bulk billed check-ups, cleans and fillings under the Child Dental Benefits Schedule, up to $1,095 over two years.' },
    { type: 'service', title: 'Dental implants', content: 'Single dental implants start from $4,500 including the crown. We offer free implant consultations with a CT scan.' },
    { type: 'service', title: 'Sleep dentistry', content: 'We offer IV sedation for anxious patients and wisdom tooth removal, provided by a registered anaesthetist.' },
    { type: 'area', title: 'Clinic locations', content: 'Our clinics are in Surry Hills and Chatswood, with a new Parramatta clinic opening soon. We see patients from across Sydney.' },
    { type: 'pricing', title: 'Price list summary', content: 'Check-up and clean $249. Emergency consult $120. White filling from $220. Root canal from $1,200. Crown from $1,750. Extraction from $250.' },
  ],
  solar: [
    { type: 'faq', title: 'Installation time', content: 'Most residential installs take one day. Larger systems with batteries may take two days. We handle all grid connection paperwork with Energex.' },
    { type: 'faq', title: 'Panels and inverters we use', content: 'We install Tier 1 panels from Jinko, Trina and REC, and inverters from Sungrow, Fronius and Enphase.' },
    { type: 'faq', title: 'Warranty', content: 'Panels include a 25-year performance warranty. Inverters have a 10-year warranty. Our workmanship warranty is 10 years.' },
    { type: 'faq', title: 'Finance', content: 'We offer 0% interest finance over 24 months through Brighte, subject to approval. Green loans are also available.' },
    { type: 'faq', title: 'Council approval', content: 'Most residential solar systems in Queensland do not need council approval. We check heritage and body corporate rules for you.' },
    { type: 'service', title: 'Residential solar systems', content: 'A 6.6kW system costs around $5,490 installed after the STC rebate. A 10kW system costs around $7,990. Systems suit bills from $400 per quarter.' },
    { type: 'service', title: 'Home batteries', content: 'Tesla Powerwall 3 costs from $11,990 installed after the federal Cheaper Home Batteries rebate. Sungrow 9.6kWh batteries cost from $7,490.' },
    { type: 'service', title: 'EV chargers', content: 'A 7kW home EV charger costs from $1,690 installed. Solar-aware chargers can charge your car using excess solar.' },
    { type: 'service', title: 'Commercial solar', content: 'Commercial systems from 30kW to 500kW, with typical paybacks of 3 to 5 years. Our commercial team prepares a detailed proposal.' },
    { type: 'service', title: 'Panel cleaning and servicing', content: 'Annual system health check and panel clean costs $199 for up to 20 panels.' },
    { type: 'area', title: 'Service areas', content: 'We service Brisbane, Logan, Ipswich, Moreton Bay, Redlands and the Gold Coast up to Coomera.' },
  ],
}

export const CALL_SCRIPTS: Record<Industry, { use_case: 'inbound' | 'missed_call_callback' | 'speed_to_lead' | 'outbound'; outcome: 'booked' | 'qualified' | 'callback' | 'not_interested' | 'voicemail' | 'transferred' | 'no_answer' | 'resolved'; lines: [('agent' | 'contact'), string][] }[]> = {
  dental: [
    {
      use_case: 'inbound',
      outcome: 'booked',
      lines: [
        ['agent', 'Good morning, thanks for calling Harbour Smile Dental. This is Ava, how can I help?'],
        ['contact', 'Hi, I’d like to book a check-up and clean.'],
        ['agent', 'Lovely. Are you an existing patient with us?'],
        ['contact', 'No, first time.'],
        ['agent', 'Welcome! A new patient check-up is $249 including x-rays. I have Tuesday at 10am or Wednesday at 3:30pm.'],
        ['contact', 'Wednesday 3:30 is perfect, thanks.'],
        ['agent', 'Great, you’re booked for Wednesday at 3:30pm. I’ll text you a confirmation now.'],
      ],
    },
    {
      use_case: 'missed_call_callback',
      outcome: 'booked',
      lines: [
        ['agent', 'Hi, this is Ava from Harbour Smile Dental returning your missed call. How can I help?'],
        ['contact', 'Oh thanks! I chipped my front tooth.'],
        ['agent', 'Sorry to hear that. We have an emergency slot at 1:15pm today. Would that work?'],
        ['contact', 'Yes, lovely, thank you.'],
      ],
    },
    {
      use_case: 'speed_to_lead',
      outcome: 'qualified',
      lines: [
        ['agent', 'Hi, it’s Ava from Harbour Smile Dental. You just enquired about Invisalign on Facebook — is now a good time?'],
        ['contact', 'Yeah sure, that was quick!'],
        ['agent', 'Are you hoping to start treatment in the next three months?'],
        ['contact', 'Yes, ideally before summer.'],
        ['agent', 'Perfect. I’ll book your free 3D scan consult. Thursday at 5pm?'],
        ['contact', 'Great.'],
      ],
    },
    {
      use_case: 'outbound',
      outcome: 'not_interested',
      lines: [
        ['agent', 'Hi, this is Ava from Harbour Smile Dental. It’s been over a year since your last check-up. Would you like to book in?'],
        ['contact', 'Not right now thanks, I’ve moved interstate.'],
        ['agent', 'No worries at all, I’ll update our records. Have a lovely day!'],
      ],
    },
    {
      use_case: 'inbound',
      outcome: 'transferred',
      lines: [
        ['agent', 'Thanks for calling Harbour Smile Dental, this is Ava.'],
        ['contact', 'I want to talk about a billing problem with my last invoice.'],
        ['agent', 'I understand. Let me transfer you to our practice manager, Mark.'],
      ],
    },
  ],
  solar: [
    {
      use_case: 'speed_to_lead',
      outcome: 'booked',
      lines: [
        ['agent', 'Hi, this is Sol from Coastline Solar. You requested a solar quote a moment ago — got two minutes?'],
        ['contact', 'Yep, go for it.'],
        ['agent', 'Roughly what’s your quarterly power bill?'],
        ['contact', 'About 700 dollars.'],
        ['agent', 'A 10kW system would suit. I can book a free roof assessment on Friday at 9am.'],
        ['contact', 'Perfect, book it.'],
      ],
    },
    {
      use_case: 'inbound',
      outcome: 'resolved',
      lines: [
        ['agent', 'Coastline Solar, this is Sol. How can I help?'],
        ['contact', 'Is my suburb, Redcliffe, in your service area?'],
        ['agent', 'Yes, we service all of Moreton Bay including Redcliffe.'],
        ['contact', 'Great, thanks.'],
      ],
    },
    {
      use_case: 'outbound',
      outcome: 'callback',
      lines: [
        ['agent', 'Hi, Sol from Coastline Solar. You asked about batteries last month — still interested?'],
        ['contact', 'Maybe, can you call me back next week? I’m at work.'],
        ['agent', 'Of course. I’ll call you Tuesday afternoon.'],
      ],
    },
  ],
}

export const AD_CAMPAIGNS: Record<Industry, { name: string; objective: 'leads' | 'traffic' | 'sales' | 'awareness' | 'engagement' | 'messages' }[]> = {
  dental: [
    { name: 'Invisalign Free Consult — Sydney', objective: 'leads' },
    { name: 'Whitening Spring Offer', objective: 'leads' },
    { name: 'New Patient Check-up $249', objective: 'messages' },
    { name: 'Chatswood Clinic Launch', objective: 'awareness' },
    { name: 'Implants Search — Brand + Generic', objective: 'leads' },
    { name: 'Emergency Dentist Near Me', objective: 'traffic' },
    { name: 'Kids CDBS Awareness', objective: 'engagement' },
    { name: 'Veneers Smile Makeover', objective: 'leads' },
    { name: 'Retargeting — Website Visitors', objective: 'sales' },
    { name: 'TikTok — Smile Transformations', objective: 'awareness' },
    { name: 'LinkedIn — Corporate Dental Plans', objective: 'leads' },
    { name: 'Google — Dentist Surry Hills', objective: 'leads' },
  ],
  solar: [
    { name: 'Solar Quote — Brisbane North', objective: 'leads' },
    { name: 'Battery Rebate 2026', objective: 'leads' },
    { name: 'EV Charger Bundle', objective: 'traffic' },
    { name: 'Commercial Solar — LinkedIn', objective: 'leads' },
  ],
}

export const AD_HEADLINES: Record<Industry, string[]> = {
  dental: ['Straighter teeth, no metal', 'Your brightest smile in 90 minutes', 'New patients: check-up $249', 'Same-day emergency dentist'],
  solar: ['Slash your power bill', 'Save 30% on home batteries', 'Charge your EV with sunshine', 'Commercial solar, 4-year payback'],
}

export const TEAM = [
  { name: 'Habibur Rahman', title: 'Agency Director', role: 'owner' as const },
  { name: 'Sarah Mitchell', title: 'Operations Manager', role: 'admin' as const },
  { name: 'Mark Thompson', title: 'Practice Manager', role: 'manager' as const },
  { name: 'Jess Nguyen', title: 'Customer Support', role: 'agent' as const },
  { name: 'Tom Walker', title: 'Sales Consultant', role: 'agent' as const },
  { name: 'Emily Chen', title: 'Client (read-only)', role: 'viewer' as const },
]

export const MEDIA_LIBRARY: { name: string; hue: number; type: 'image' | 'video'; w: number; h: number }[] = [
  { name: 'smile-hero.jpg', hue: 24, type: 'image', w: 1080, h: 1080 },
  { name: 'clinic-reception.jpg', hue: 200, type: 'image', w: 1350, h: 1080 },
  { name: 'team-photo.jpg', hue: 32, type: 'image', w: 1600, h: 900 },
  { name: 'whitening-before-after.jpg', hue: 45, type: 'image', w: 1080, h: 1350 },
  { name: 'invisalign-promo.mp4', hue: 210, type: 'video', w: 1080, h: 1920 },
  { name: 'kids-dental.jpg', hue: 160, type: 'image', w: 1080, h: 1080 },
  { name: 'dr-patel-portrait.jpg', hue: 12, type: 'image', w: 1080, h: 1350 },
  { name: 'chatswood-fitout.jpg', hue: 270, type: 'image', w: 1920, h: 1080 },
  { name: 'flossing-tips.png', hue: 190, type: 'image', w: 1080, h: 1080 },
  { name: 'reviews-milestone.png', hue: 30, type: 'image', w: 1080, h: 1080 },
  { name: 'reel-day-in-clinic.mp4', hue: 340, type: 'video', w: 1080, h: 1920 },
  { name: 'saturday-hours.png', hue: 55, type: 'image', w: 1080, h: 1080 },
]

/** A tiny inline SVG placeholder “photo” so the demo needs no external images. */
export function placeholderImage(label: string, hue: number, w = 1080, h = 1080): string {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${w} ${h}'><defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='hsl(${hue},80%,72%)'/><stop offset='1' stop-color='hsl(${(hue + 40) % 360},75%,52%)'/></linearGradient></defs><rect width='100%' height='100%' fill='url(#g)'/><circle cx='${w * 0.78}' cy='${h * 0.24}' r='${Math.min(w, h) * 0.12}' fill='rgba(255,255,255,0.35)'/><path d='M0 ${h * 0.78} L${w * 0.3} ${h * 0.5} L${w * 0.55} ${h * 0.72} L${w * 0.75} ${h * 0.58} L${w} ${h * 0.8} L${w} ${h} L0 ${h}Z' fill='rgba(57,57,57,0.25)'/><text x='50%' y='${h * 0.92}' font-family='Inter,Arial' font-size='${Math.round(Math.min(w, h) * 0.045)}' fill='rgba(57,57,57,0.75)' text-anchor='middle'>${label}</text></svg>`
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
}

export function avatarColour(seed: string): string {
  // Light tints so #393939 initials keep AA contrast.
  const palette = ['#F9A66C', '#9CCBF2', '#FFC37A', '#8FD1B1', '#C3B9EE', '#F4A3BF', '#8ED0F0', '#F2ABA5']
  let h = 0
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0
  return palette[h % palette.length]
}
