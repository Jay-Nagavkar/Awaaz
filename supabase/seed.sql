-- ============================================================
-- AWAAZ — Supabase Seed Data
-- Realistic Navi Mumbai / Mumbai ward sample data
-- Run AFTER schema.sql
-- ============================================================

-- ============================================================
-- WARDS (4 Navi Mumbai / Mumbai wards)
-- ============================================================
INSERT INTO wards (id, name, code, city, officer_name, officer_email, avg_sla_days, population, area_sq_km) VALUES
(
  'aaaaaaaa-0001-0001-0001-000000000001',
  'Vashi',
  'NM-01',
  'Navi Mumbai',
  'Rajesh Pawar',
  'rpawar@nmmc.gov.in',
  5,
  185000,
  22.5
),
(
  'aaaaaaaa-0001-0001-0001-000000000002',
  'Nerul',
  'NM-02',
  'Navi Mumbai',
  'Sunita Desai',
  'sdesai@nmmc.gov.in',
  7,
  210000,
  18.3
),
(
  'aaaaaaaa-0001-0001-0001-000000000003',
  'Kharghar',
  'NM-03',
  'Navi Mumbai',
  'Mahesh Kulkarni',
  'mkulkarni@nmmc.gov.in',
  6,
  175000,
  25.1
),
(
  'aaaaaaaa-0001-0001-0001-000000000004',
  'Panvel',
  'NM-04',
  'Navi Mumbai',
  'Priya Sharma',
  'psharma@nmmc.gov.in',
  9,
  290000,
  31.7
);

-- ============================================================
-- CLUSTERS (auto-grouped complaints)
-- ============================================================
INSERT INTO clusters (id, ward_id, issue_category, landmark_normalized, household_count, ticket_count, urgency_score, status, created_at) VALUES
(
  'cccccccc-0001-0001-0001-000000000001',
  'aaaaaaaa-0001-0001-0001-000000000001',
  'water',
  'Sector 17 Vashi',
  38,
  12,
  3.8,
  'active',
  NOW() - INTERVAL '5 days'
),
(
  'cccccccc-0001-0001-0001-000000000002',
  'aaaaaaaa-0001-0001-0001-000000000002',
  'garbage',
  'Nerul Sector 21 Market',
  22,
  8,
  2.5,
  'active',
  NOW() - INTERVAL '3 days'
),
(
  'cccccccc-0001-0001-0001-000000000003',
  'aaaaaaaa-0001-0001-0001-000000000003',
  'road',
  'Kharghar Sector 7 Main Road',
  15,
  5,
  2.1,
  'active',
  NOW() - INTERVAL '8 days'
),
(
  'cccccccc-0001-0001-0001-000000000004',
  'aaaaaaaa-0001-0001-0001-000000000004',
  'pension',
  'Panvel Old Town',
  6,
  3,
  1.5,
  'active',
  NOW() - INTERVAL '12 days'
),
(
  'cccccccc-0001-0001-0001-000000000005',
  'aaaaaaaa-0001-0001-0001-000000000001',
  'electricity',
  'Vashi Plot 23 CIDCO Colony',
  11,
  4,
  2.9,
  'escalated',
  NOW() - INTERVAL '10 days'
),
(
  'cccccccc-0001-0001-0001-000000000006',
  'aaaaaaaa-0001-0001-0001-000000000002',
  'water',
  'Nerul Sector 6 Ramabai Nagar',
  29,
  9,
  3.2,
  'resolved',
  NOW() - INTERVAL '15 days'
),
(
  'cccccccc-0001-0001-0001-000000000007',
  'aaaaaaaa-0001-0001-0001-000000000003',
  'drainage',
  'Kharghar Sector 12 Nala',
  18,
  6,
  2.7,
  'active',
  NOW() - INTERVAL '6 days'
),
(
  'cccccccc-0001-0001-0001-000000000008',
  'aaaaaaaa-0001-0001-0001-000000000004',
  'garbage',
  'Panvel Station Road',
  44,
  14,
  4.1,
  'escalated',
  NOW() - INTERVAL '9 days'
);

-- ============================================================
-- TICKETS (20 realistic tickets across wards & statuses)
-- Covers all statuses for Time-Travel Slider demo
-- ============================================================

-- ---- VASHI WATER SHORTAGE (Cluster 1) ----
INSERT INTO tickets (id, ticket_code, cluster_id, ward_id, language, issue_category, summary_en, summary_native, landmark_raw, landmark_matched, duration_days, people_affected, urgency, phone_masked, status, escalation_level, officer_marked_fixed_at, citizen_confirmed_at, created_at) VALUES
(
  'tttttttt-0001-0001-0001-000000000001',
  '482910',
  'cccccccc-0001-0001-0001-000000000001',
  'aaaaaaaa-0001-0001-0001-000000000001',
  'hi-IN',
  'water',
  'No water supply in Sector 17 Vashi for 5 days. Approximately 150 families affected.',
  'वाशी सेक्टर 17 में 5 दिनों से पानी नहीं आ रहा है। लगभग 150 परिवार प्रभावित हैं।',
  'sector 17 ke paas vashi mein',
  'Sector 17 Vashi',
  5,
  150,
  'high',
  '******7823',
  'open',
  0,
  NULL,
  NULL,
  NOW() - INTERVAL '5 days'
),
(
  'tttttttt-0001-0001-0001-000000000002',
  '319045',
  'cccccccc-0001-0001-0001-000000000001',
  'aaaaaaaa-0001-0001-0001-000000000001',
  'mr-IN',
  'water',
  'Water supply disruption in Sector 17 Vashi. Pipeline burst suspected.',
  'वाशी सेक्टर १७ मध्ये पाणीपुरवठा बंद आहे. पाईपलाईन फुटल्याचा संशय आहे.',
  'vashi sector satra pani nahi',
  'Sector 17 Vashi',
  4,
  200,
  'high',
  '******2341',
  'assigned',
  0,
  NULL,
  NULL,
  NOW() - INTERVAL '4 days'
),
(
  'tttttttt-0001-0001-0001-000000000003',
  '751203',
  'cccccccc-0001-0001-0001-000000000001',
  'aaaaaaaa-0001-0001-0001-000000000001',
  'en-IN',
  'water',
  'No water supply since last week in Sector 17 area. Building society has 38 flats affected.',
  'No water supply since last week in Sector 17 area. Building society has 38 flats affected.',
  'Sector 17 Vashi near the market',
  'Sector 17 Vashi',
  7,
  190,
  'high',
  '******9012',
  'awaiting_citizen_confirmation',
  0,
  NOW() - INTERVAL '1 day',
  NULL,
  NOW() - INTERVAL '7 days'
),

-- ---- NERUL GARBAGE (Cluster 2) ----
(
  'tttttttt-0001-0001-0001-000000000004',
  '628341',
  'cccccccc-0001-0001-0001-000000000002',
  'aaaaaaaa-0001-0001-0001-000000000002',
  'hi-IN',
  'garbage',
  'Garbage not collected near Sector 21 market for 3 days. Stray dogs and flies causing health risk.',
  'सेक्टर 21 बाजार के पास 3 दिनों से कूड़ा नहीं उठाया गया। कुत्ते और मक्खियों से स्वास्थ्य खतरा।',
  'sector 21 market ke bahar kuda pada hai',
  'Nerul Sector 21 Market',
  3,
  80,
  'high',
  '******5612',
  'open',
  0,
  NULL,
  NULL,
  NOW() - INTERVAL '3 days'
),
(
  'tttttttt-0001-0001-0001-000000000005',
  '394820',
  'cccccccc-0001-0001-0001-000000000002',
  'aaaaaaaa-0001-0001-0001-000000000002',
  'en-IN',
  'garbage',
  'Overflowing garbage bins near Nerul Sector 21 market. No collection for 3 days.',
  'Overflowing garbage bins near Nerul Sector 21 market. No collection for 3 days.',
  'Nerul market sector 21',
  'Nerul Sector 21 Market',
  3,
  60,
  'normal',
  '******4401',
  'confirmed_closed',
  0,
  NOW() - INTERVAL '1 day',
  NOW() - INTERVAL '6 hours',
  NOW() - INTERVAL '5 days'
),

-- ---- KHARGHAR ROAD (Cluster 3) ----
(
  'tttttttt-0001-0001-0001-000000000006',
  '573918',
  'cccccccc-0001-0001-0001-000000000003',
  'aaaaaaaa-0001-0001-0001-000000000003',
  'mr-IN',
  'road',
  'Large pothole on Sector 7 main road causing accidents. 2 bikes have already fallen.',
  'खारघर सेक्टर ७ मुख्य रस्त्यावर मोठा खड्डा आहे. आधीच २ दुचाकी पडल्या आहेत.',
  'kharghar sector 7 road khad da',
  'Kharghar Sector 7 Main Road',
  8,
  500,
  'emergency',
  '******6789',
  'reopened_escalated',
  1,
  NOW() - INTERVAL '3 days',
  NULL,
  NOW() - INTERVAL '8 days'
),
(
  'tttttttt-0001-0001-0001-000000000007',
  '102847',
  'cccccccc-0001-0001-0001-000000000003',
  'aaaaaaaa-0001-0001-0001-000000000003',
  'hi-IN',
  'road',
  'Road near Sector 7 Kharghar has open pothole for a week. Very dangerous especially at night.',
  'खारघर सेक्टर 7 के पास एक हफ्ते से सड़क में गड्ढा है। रात में बहुत खतरनाक।',
  'kharghar sector saat sadak mein gadda',
  'Kharghar Sector 7 Main Road',
  7,
  300,
  'high',
  '******3456',
  'assigned',
  1,
  NULL,
  NULL,
  NOW() - INTERVAL '7 days'
),

-- ---- PANVEL PENSION (Cluster 4) ----
(
  'tttttttt-0001-0001-0001-000000000008',
  '847562',
  'cccccccc-0001-0001-0001-000000000004',
  'aaaaaaaa-0001-0001-0001-000000000004',
  'mr-IN',
  'pension',
  'Old age pension payment not received for 3 months. 72-year-old widower from Panvel Old Town.',
  'पनवेल जुन्या शहरातील ७२ वर्षीय विधुराला ३ महिन्यांपासून वृद्धापकाळ निवृत्तीवेतन मिळाले नाही.',
  'panvel juna gavat pension nahi milat',
  'Panvel Old Town',
  90,
  1,
  'high',
  '******1122',
  'open',
  0,
  NULL,
  NULL,
  NOW() - INTERVAL '12 days'
),
(
  'tttttttt-0001-0001-0001-000000000009',
  '293741',
  'cccccccc-0001-0001-0001-000000000004',
  'aaaaaaaa-0001-0001-0001-000000000004',
  'hi-IN',
  'pension',
  'Widow pension stopped abruptly for 68-year-old woman in Panvel Old Town. Documents submitted twice, no response.',
  'पनवेल पुराने शहर में 68 वर्षीय विधवा की पेंशन अचानक बंद हो गई। दस्तावेज दो बार जमा किए, कोई जवाब नहीं।',
  'panvel purane gaon mein pension band ho gayi',
  'Panvel Old Town',
  60,
  1,
  'high',
  '******8899',
  'awaiting_citizen_confirmation',
  0,
  NOW() - INTERVAL '2 days',
  NULL,
  NOW() - INTERVAL '10 days'
),

-- ---- VASHI ELECTRICITY (Cluster 5 — ESCALATED) ----
(
  'tttttttt-0001-0001-0001-000000000010',
  '615830',
  'cccccccc-0001-0001-0001-000000000005',
  'aaaaaaaa-0001-0001-0001-000000000001',
  'en-IN',
  'electricity',
  'Frequent power cuts in CIDCO Colony Plot 23 Vashi. 3-4 hours of outage daily for 10 days.',
  'Frequent power cuts in CIDCO Colony Plot 23 Vashi. 3-4 hours of outage daily for 10 days.',
  'Plot 23 CIDCO colony Vashi',
  'Vashi Plot 23 CIDCO Colony',
  10,
  110,
  'high',
  '******7701',
  'reopened_escalated',
  2,
  NOW() - INTERVAL '5 days',
  NULL,
  NOW() - INTERVAL '10 days'
),
(
  'tttttttt-0001-0001-0001-000000000011',
  '472916',
  'cccccccc-0001-0001-0001-000000000005',
  'aaaaaaaa-0001-0001-0001-000000000001',
  'hi-IN',
  'electricity',
  'Power outage every day at CIDCO Plot 23 area. Transformers making loud noise — possible safety hazard.',
  'सीआईडीसीओ प्लॉट 23 क्षेत्र में रोज बिजली जाती है। ट्रांसफॉर्मर से तेज आवाज आ रही है — संभावित खतरा।',
  'cidco plot 23 ke paas bijli nahi aati',
  'Vashi Plot 23 CIDCO Colony',
  10,
  120,
  'emergency',
  '******5544',
  'open',
  2,
  NULL,
  NULL,
  NOW() - INTERVAL '10 days'
),

-- ---- NERUL WATER (Cluster 6 — RESOLVED for Honesty Gap demo) ----
(
  'tttttttt-0001-0001-0001-000000000012',
  '839204',
  'cccccccc-0001-0001-0001-000000000006',
  'aaaaaaaa-0001-0001-0001-000000000002',
  'mr-IN',
  'water',
  'Contaminated water supply in Ramabai Nagar Sector 6 Nerul. Brownish water coming from taps.',
  'नेरुळ सेक्टर ६ रामाबाई नगरमध्ये दूषित पाणीपुरवठा. नळातून तपकिरी पाणी येत आहे.',
  'nerul sector 6 ramabai nagar ganda pani',
  'Nerul Sector 6 Ramabai Nagar',
  5,
  290,
  'emergency',
  '******6630',
  'confirmed_closed',
  0,
  NOW() - INTERVAL '10 days',
  NOW() - INTERVAL '8 days',
  NOW() - INTERVAL '15 days'
),
(
  'tttttttt-0001-0001-0001-000000000013',
  '501837',
  'cccccccc-0001-0001-0001-000000000006',
  'aaaaaaaa-0001-0001-0001-000000000002',
  'hi-IN',
  'water',
  'No water for 5 days at Ramabai Nagar Nerul. Tanker promised but never arrived.',
  'नेरुल रामाबाई नगर में 5 दिनों से पानी नहीं। टैंकर का वादा किया लेकिन कभी नहीं आया।',
  'nerul ramabai nagar paani nahi',
  'Nerul Sector 6 Ramabai Nagar',
  5,
  200,
  'high',
  '******9900',
  'awaiting_citizen_confirmation',  -- officer claims fixed but citizen hasn't confirmed
  0,
  NOW() - INTERVAL '11 days',
  NULL,
  NOW() - INTERVAL '15 days'
),

-- ---- KHARGHAR DRAINAGE (Cluster 7) ----
(
  'tttttttt-0001-0001-0001-000000000014',
  '267490',
  'cccccccc-0001-0001-0001-000000000007',
  'aaaaaaaa-0001-0001-0001-000000000003',
  'mr-IN',
  'drainage',
  'Nala overflowing near Sector 12 Kharghar. Sewage water entering homes. Affecting 18 households.',
  'खारघर सेक्टर १२ जवळील नाला ओसंडून वाहत आहे. सांडपाणी घरांमध्ये शिरत आहे. १८ घरे प्रभावित.',
  'kharghar sector 12 nala tupphalat ahe',
  'Kharghar Sector 12 Nala',
  6,
  90,
  'high',
  '******3312',
  'open',
  0,
  NULL,
  NULL,
  NOW() - INTERVAL '6 days'
),

-- ---- PANVEL GARBAGE (Cluster 8 — ESCALATED) ----
(
  'tttttttt-0001-0001-0001-000000000015',
  '934821',
  'cccccccc-0001-0001-0001-000000000008',
  'aaaaaaaa-0001-0001-0001-000000000004',
  'hi-IN',
  'garbage',
  'Garbage mountain near Panvel Station Road. No pickup for 9 days. Stench unbearable.',
  'पनवेल स्टेशन रोड के पास कूड़े का पहाड़। 9 दिनों से सफाई नहीं। बदबू असहनीय।',
  'panvel station road kuda bahut jyada',
  'Panvel Station Road',
  9,
  440,
  'high',
  '******7723',
  'reopened_escalated',
  1,
  NOW() - INTERVAL '4 days',
  NULL,
  NOW() - INTERVAL '9 days'
),
(
  'tttttttt-0001-0001-0001-000000000016',
  '185047',
  'cccccccc-0001-0001-0001-000000000008',
  'aaaaaaaa-0001-0001-0001-000000000004',
  'en-IN',
  'garbage',
  'Panvel station road garbage has been piling up. Health officials need to check urgently.',
  'Panvel station road garbage has been piling up. Health officials need to check urgently.',
  'station road panvel near bus stop',
  'Panvel Station Road',
  9,
  350,
  'high',
  '******6612',
  'assigned',
  1,
  NULL,
  NULL,
  NOW() - INTERVAL '8 days'
),

-- ---- STANDALONE TICKETS (no cluster, for variety) ----
(
  'tttttttt-0001-0001-0001-000000000017',
  '703928',
  NULL,
  'aaaaaaaa-0001-0001-0001-000000000002',
  'en-IN',
  'street_light',
  'Street light near Nerul Sector 25 park not working for 2 weeks. Very dark at night — safety concern.',
  'Street light near Nerul Sector 25 park not working for 2 weeks. Very dark at night — safety concern.',
  'nerul sector 25 park streetlight broken',
  'Nerul Sector 25 Park',
  14,
  200,
  'normal',
  '******4411',
  'open',
  0,
  NULL,
  NULL,
  NOW() - INTERVAL '14 days'
),
(
  'tttttttt-0001-0001-0001-000000000018',
  '819374',
  NULL,
  'aaaaaaaa-0001-0001-0001-000000000003',
  'hi-IN',
  'road',
  'Open manhole on Kharghar Sector 15 road near children school. Emergency - child almost fell in.',
  'खारघर सेक्टर 15 स्कूल के पास खुला मैनहोल। आपात — बच्चा लगभग गिर गया।',
  'kharghar sector 15 school ke paas khula manhole',
  'Kharghar Sector 15 School Road',
  1,
  400,
  'emergency',
  '******2219',
  'assigned',
  0,
  NULL,
  NULL,
  NOW() - INTERVAL '1 day'
),
(
  'tttttttt-0001-0001-0001-000000000019',
  '467203',
  NULL,
  'aaaaaaaa-0001-0001-0001-000000000001',
  'mr-IN',
  'water',
  'Gas leak smell near Vashi Sector 9 residential building. Emergency - residents evacuated.',
  'वाशी सेक्टर ९ इमारतीजवळ गॅस गळतीचा वास येत आहे. आपत्कालीन - रहिवासी स्थलांतरित.',
  'vashi sector 9 imarat gas leak vatas',
  'Vashi Sector 9',
  0,
  60,
  'emergency',
  '******8801',
  'open',
  0,
  NULL,
  NULL,
  NOW() - INTERVAL '2 hours'
),
(
  'tttttttt-0001-0001-0001-000000000020',
  '582016',
  NULL,
  'aaaaaaaa-0001-0001-0001-000000000004',
  'en-IN',
  'drainage',
  'Stormwater drain blocked near Panvel Hill Road. Road flooding after every rain.',
  'Stormwater drain blocked near Panvel Hill Road. Road flooding after every rain.',
  'Panvel hill road drain blocked',
  'Panvel Hill Road',
  20,
  250,
  'high',
  '******5500',
  'deleted_by_citizen',
  0,
  NULL,
  NULL,
  NOW() - INTERVAL '20 days'
);

-- ============================================================
-- TICKET EVENTS (audit trail entries)
-- ============================================================
INSERT INTO ticket_events (ticket_id, actor_role, action, previous_status, new_status, metadata_json, created_at) VALUES

-- Ticket 482910 (open)
('tttttttt-0001-0001-0001-000000000001', 'citizen', 'filed', NULL, 'open', '{"language":"hi-IN","channel":"voice","urgency":"high"}', NOW() - INTERVAL '5 days'),

-- Ticket 319045 (assigned)
('tttttttt-0001-0001-0001-000000000002', 'citizen', 'filed', NULL, 'open', '{"language":"mr-IN","channel":"voice","urgency":"high"}', NOW() - INTERVAL '4 days'),
('tttttttt-0001-0001-0001-000000000002', 'officer', 'assigned', 'open', 'assigned', '{"officer_name":"Rajesh Pawar","note":"Dispatched plumber team"}', NOW() - INTERVAL '3 days'),

-- Ticket 751203 (awaiting confirmation)
('tttttttt-0001-0001-0001-000000000003', 'citizen', 'filed', NULL, 'open', '{"language":"en-IN","channel":"voice","urgency":"high"}', NOW() - INTERVAL '7 days'),
('tttttttt-0001-0001-0001-000000000003', 'officer', 'assigned', 'open', 'assigned', '{"officer_name":"Rajesh Pawar"}', NOW() - INTERVAL '6 days'),
('tttttttt-0001-0001-0001-000000000003', 'officer', 'marked_fixed', 'assigned', 'awaiting_citizen_confirmation', '{"officer_name":"Rajesh Pawar","note":"Pipeline repaired, water restored"}', NOW() - INTERVAL '1 day'),
('tttttttt-0001-0001-0001-000000000003', 'system', 'callback_scheduled', 'awaiting_citizen_confirmation', 'awaiting_citizen_confirmation', '{"callback_day":3,"simulated":true}', NOW() - INTERVAL '1 day'),

-- Ticket 394820 (confirmed_closed - Honesty Gap: honest closure)
('tttttttt-0001-0001-0001-000000000005', 'citizen', 'filed', NULL, 'open', '{"language":"en-IN","channel":"voice","urgency":"normal"}', NOW() - INTERVAL '5 days'),
('tttttttt-0001-0001-0001-000000000005', 'officer', 'assigned', 'open', 'assigned', '{"officer_name":"Sunita Desai"}', NOW() - INTERVAL '4 days'),
('tttttttt-0001-0001-0001-000000000005', 'officer', 'marked_fixed', 'assigned', 'awaiting_citizen_confirmation', '{"officer_name":"Sunita Desai","note":"Garbage collected, area cleaned"}', NOW() - INTERVAL '1 day'),
('tttttttt-0001-0001-0001-000000000005', 'citizen', 'confirmed_closed', 'awaiting_citizen_confirmation', 'confirmed_closed', '{"callback_day":3,"response":"yes","simulated":true}', NOW() - INTERVAL '6 hours'),

-- Ticket 573918 (reopened_escalated - Honesty Gap: dishonest closure)
('tttttttt-0001-0001-0001-000000000006', 'citizen', 'filed', NULL, 'open', '{"language":"mr-IN","channel":"voice","urgency":"emergency"}', NOW() - INTERVAL '8 days'),
('tttttttt-0001-0001-0001-000000000006', 'officer', 'assigned', 'open', 'assigned', '{"officer_name":"Mahesh Kulkarni"}', NOW() - INTERVAL '7 days'),
('tttttttt-0001-0001-0001-000000000006', 'officer', 'marked_fixed', 'assigned', 'awaiting_citizen_confirmation', '{"officer_name":"Mahesh Kulkarni","note":"Pothole filled with temporary patch"}', NOW() - INTERVAL '3 days'),
('tttttttt-0001-0001-0001-000000000006', 'citizen', 'reopened', 'awaiting_citizen_confirmation', 'reopened_escalated', '{"callback_day":3,"response":"no","reason":"Patch washed away in rain. Pothole is back.","simulated":true}', NOW() - INTERVAL '2 days'),
('tttttttt-0001-0001-0001-000000000006', 'system', 'escalated', 'reopened_escalated', 'reopened_escalated', '{"escalation_level":1,"escalated_to":"Asst. Commissioner","reason":"Citizen rejected closure"}', NOW() - INTERVAL '2 days'),

-- Ticket 847562 (open pension - no officer action)
('tttttttt-0001-0001-0001-000000000008', 'citizen', 'filed', NULL, 'open', '{"language":"mr-IN","channel":"voice","urgency":"high"}', NOW() - INTERVAL '12 days'),

-- Ticket 293741 (pension awaiting confirmation)
('tttttttt-0001-0001-0001-000000000009', 'citizen', 'filed', NULL, 'open', '{"language":"hi-IN","channel":"voice","urgency":"high"}', NOW() - INTERVAL '10 days'),
('tttttttt-0001-0001-0001-000000000009', 'officer', 'assigned', 'open', 'assigned', '{"officer_name":"Priya Sharma"}', NOW() - INTERVAL '8 days'),
('tttttttt-0001-0001-0001-000000000009', 'officer', 'marked_fixed', 'assigned', 'awaiting_citizen_confirmation', '{"officer_name":"Priya Sharma","note":"Pension reinstated in system"}', NOW() - INTERVAL '2 days'),

-- Ticket 615830 (escalated level 2 - electricity)
('tttttttt-0001-0001-0001-000000000010', 'citizen', 'filed', NULL, 'open', '{"language":"en-IN","channel":"voice","urgency":"high"}', NOW() - INTERVAL '10 days'),
('tttttttt-0001-0001-0001-000000000010', 'officer', 'assigned', 'open', 'assigned', '{"officer_name":"Rajesh Pawar"}', NOW() - INTERVAL '9 days'),
('tttttttt-0001-0001-0001-000000000010', 'officer', 'marked_fixed', 'assigned', 'awaiting_citizen_confirmation', '{"officer_name":"Rajesh Pawar","note":"Transformer checked"}', NOW() - INTERVAL '5 days'),
('tttttttt-0001-0001-0001-000000000010', 'citizen', 'reopened', 'awaiting_citizen_confirmation', 'reopened_escalated', '{"callback_day":3,"response":"no","reason":"Power cuts continue daily","simulated":true}', NOW() - INTERVAL '4 days'),
('tttttttt-0001-0001-0001-000000000010', 'system', 'escalated', 'reopened_escalated', 'reopened_escalated', '{"escalation_level":1,"escalated_to":"Asst. Commissioner"}', NOW() - INTERVAL '4 days'),
('tttttttt-0001-0001-0001-000000000010', 'system', 'escalated', 'reopened_escalated', 'reopened_escalated', '{"escalation_level":2,"escalated_to":"Dy. Commissioner","reason":"No action after day 7"}', NOW() - INTERVAL '2 days'),

-- Ticket 839204 (confirmed_closed Nerul water - Honesty Gap demo)
('tttttttt-0001-0001-0001-000000000012', 'citizen', 'filed', NULL, 'open', '{"language":"mr-IN","channel":"voice","urgency":"emergency"}', NOW() - INTERVAL '15 days'),
('tttttttt-0001-0001-0001-000000000012', 'officer', 'assigned', 'open', 'assigned', '{"officer_name":"Sunita Desai"}', NOW() - INTERVAL '14 days'),
('tttttttt-0001-0001-0001-000000000012', 'officer', 'marked_fixed', 'assigned', 'awaiting_citizen_confirmation', '{"officer_name":"Sunita Desai","note":"New pipeline laid, water quality tested"}', NOW() - INTERVAL '10 days'),
('tttttttt-0001-0001-0001-000000000012', 'citizen', 'confirmed_closed', 'awaiting_citizen_confirmation', 'confirmed_closed', '{"callback_day":7,"response":"yes","simulated":true}', NOW() - INTERVAL '8 days'),

-- Ticket 501837 (awaiting confirmation - Honesty Gap: not yet confirmed)
('tttttttt-0001-0001-0001-000000000013', 'citizen', 'filed', NULL, 'open', '{"language":"hi-IN","channel":"voice","urgency":"high"}', NOW() - INTERVAL '15 days'),
('tttttttt-0001-0001-0001-000000000013', 'officer', 'assigned', 'open', 'assigned', '{"officer_name":"Sunita Desai"}', NOW() - INTERVAL '13 days'),
('tttttttt-0001-0001-0001-000000000013', 'officer', 'marked_fixed', 'assigned', 'awaiting_citizen_confirmation', '{"officer_name":"Sunita Desai","note":"Tanker arranged"}', NOW() - INTERVAL '11 days'),

-- Ticket 819374 (emergency open manhole)
('tttttttt-0001-0001-0001-000000000018', 'citizen', 'filed', NULL, 'open', '{"language":"hi-IN","channel":"voice","urgency":"emergency","emergency_flag":true}', NOW() - INTERVAL '1 day'),
('tttttttt-0001-0001-0001-000000000018', 'officer', 'assigned', 'open', 'assigned', '{"officer_name":"Mahesh Kulkarni","note":"Emergency - dispatching crew immediately"}', NOW() - INTERVAL '20 hours'),

-- Ticket 582016 (deleted_by_citizen)
('tttttttt-0001-0001-0001-000000000020', 'citizen', 'filed', NULL, 'open', '{"language":"en-IN","channel":"voice","urgency":"high"}', NOW() - INTERVAL '20 days'),
('tttttttt-0001-0001-0001-000000000020', 'citizen', 'deleted', 'open', 'deleted_by_citizen', '{"reason":"Resolved by municipality separately"}', NOW() - INTERVAL '15 days');

