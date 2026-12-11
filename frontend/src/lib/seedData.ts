import {
  ActivityLog,
  Announcement,
  Barangay,
  Child,
  MealItem,
  MonthlyReport,
  NutritionModule,
  ParentGroupFamily,
  TryAtHomeActivity,
  User,
} from './types';
import { hashPassword } from './security';

export const SEED_BARANGAYS: Barangay[] = [
  {
    id: 'brgy-1',
    name: 'Barangay Manguring',
    municipality: 'Calabanga, Camarines Sur',
    zoneCount: 7,
    createdAt: '2026-08-01',
  },
];

export const MANGURING_ZONES = [
  'Zone 1, Barangay Manguring',
  'Zone 2, Barangay Manguring',
  'Zone 3, Barangay Manguring',
  'Zone 4, Barangay Manguring',
  'Zone 5, Barangay Manguring',
  'Zone 6, Barangay Manguring',
  'Zone 7, Barangay Manguring',
];

const DEFAULT_PASS = hashPassword('Password123!', 'nutrilearn-demo-salt-2026');

export const SEED_USERS: User[] = [
  {
    id: 'usr-1',
    name: 'Nurse Ana Reyes',
    email: 'ana.reyes@nutrilearn.ph',
    role: 'chw',
    displayRole: 'Health Worker',
    location: 'Zone 1, Barangay Manguring',
    zone: 'Zone 1',
    barangay: 'Barangay Manguring',
    status: 'Active',
    lastLogin: 'Today',
    registeredDate: '2026-08-10',
    ...DEFAULT_PASS,
  },
  {
    id: 'usr-2',
    name: 'Maria Santos',
    email: 'maria.santos@nutrilearn.ph',
    role: 'parent',
    displayRole: 'Parent/Guardian',
    relationship: 'Mother',
    location: 'Zone 1, Barangay Manguring',
    zone: 'Zone 1',
    barangay: 'Barangay Manguring',
    status: 'Active',
    lastLogin: 'Today',
    registeredDate: '2026-08-12',
    ...DEFAULT_PASS,
  },
  {
    id: 'usr-3',
    name: 'Nurse Ben Cruz',
    email: 'ben.cruz@nutrilearn.ph',
    role: 'chw',
    displayRole: 'Health Worker',
    location: 'Zone 2, Barangay Manguring',
    zone: 'Zone 2',
    barangay: 'Barangay Manguring',
    status: 'Active',
    lastLogin: 'Yesterday',
    registeredDate: '2026-08-15',
    ...DEFAULT_PASS,
  },
  {
    id: 'usr-5',
    name: 'Nurse Carla Lim',
    email: 'carla.lim@nutrilearn.ph',
    role: 'chw',
    displayRole: 'Health Worker',
    location: 'Zone 5, Barangay Manguring',
    zone: 'Zone 5',
    barangay: 'Barangay Manguring',
    status: 'Active',
    lastLogin: '2 days ago',
    registeredDate: '2026-08-20',
    ...DEFAULT_PASS,
  },
  {
    id: 'usr-admin',
    name: 'Dr. Jose Lim',
    email: 'mho@nutrilearn.ph',
    role: 'mho',
    displayRole: 'Administrator',
    location: 'Barangay Manguring Health Office',
    zone: 'All Zones',
    barangay: 'Barangay Manguring',
    status: 'Active',
    lastLogin: 'Today',
    registeredDate: '2026-08-01',
    isSuperAdmin: true,
    mustChangePassword: false,
    ...DEFAULT_PASS,
  },
];

export const SEED_CHILDREN: Child[] = [
  {
    id: 'ch-102',
    name: 'Liam Santos',
    first_name: 'Liam',
    last_name: 'Santos',
    birthDate: '2025-02-20',
    ageMonths: 18,
    ageUnit: 'Months',
    sex: 'Male',
    parentUserId: 'usr-2',
    parentName: 'Maria Santos',
    parentPhone: '0918-345-6789',
    barangay: 'Barangay Manguring',
    zone: 'Zone 1, Barangay Manguring',
    heightCm: 72.5,
    weightKg: 9.2,
    muacCm: 11.8,
    muacMm: 118,
    status: 'At Risk',
    hfaStatus: 'Normal',
    wfaStatus: 'Underweight',
    wfhStatus: 'Normal',
    muacStatus: 'Moderate',
    dewormingStatus: 'Due for Deworming',
    dewormingDate: '2026-02-10',
    dewormingNextDate: '2026-08-10',
    improved: false,
    submittedBy: 'Nurse Ana Reyes',
    lastAssessed: '2026-08-20',
    nextFollowUpDate: '2026-09-05',
    notes: 'Monitored under supplementary feeding program. Scheduled for 2nd deworming dose.',
    assignedModules: ['mod-malnutrition', 'mod-feeding', 'mod-meals', 'mod-habits'],
    completedModules: ['mod-malnutrition'],
    growthRecords: [
      { id: 'gr-6', recordDate: '2026-08-01', ageMonths: 17, weightKg: 9.2, heightCm: 72.5, muacCm: 11.8, statusNote: 'Improving', recordedBy: 'Nurse Ana Reyes' },
      { id: 'gr-5', recordDate: '2026-07-01', ageMonths: 16, weightKg: 9.0, heightCm: 72.0, muacCm: 11.7, statusNote: 'Improving', recordedBy: 'Nurse Ana Reyes' },
      { id: 'gr-4', recordDate: '2026-06-01', ageMonths: 15, weightKg: 8.7, heightCm: 71.4, muacCm: 11.6, statusNote: 'Eating well', recordedBy: 'Nurse Ana Reyes' },
      { id: 'gr-3', recordDate: '2026-05-01', ageMonths: 14, weightKg: 8.4, heightCm: 70.8, muacCm: 11.5, statusNote: 'Baseline', recordedBy: 'Nurse Ana Reyes' },
      { id: 'gr-2', recordDate: '2026-04-01', ageMonths: 13, weightKg: 8.1, heightCm: 70.1, muacCm: 11.4, statusNote: 'Monitoring', recordedBy: 'Nurse Ana Reyes' },
      { id: 'gr-1', recordDate: '2026-03-01', ageMonths: 12, weightKg: 7.8, heightCm: 69.5, muacCm: 11.3, statusNote: 'Enrolled', recordedBy: 'Nurse Ana Reyes' },
    ],
    dewormingRecords: [{ id: 'dw-102', recordDate: '2026-02-10', notes: '1st dose given; follow-up due August 2026.' }],
    followUps: [
      { id: 'fu-102', scheduledDate: '2026-09-05', guidance: 'Review enriched lugaw intake and re-weigh.', status: 'Scheduled' },
    ],
  },
];

export const SEED_PARENT_GROUPS: ParentGroupFamily[] = [
  {
    id: 'pgg-1',
    parentName: 'Maria Santos',
    parentEmail: 'maria.santos@nutrilearn.ph',
    parentPhone: '0918-345-6789',
    barangay: 'Barangay Manguring',
    zone: 'Zone 1',
    childId: 'ch-102',
    childName: 'Liam',
    childBirthDate: '2025-02-20',
    childAgeMonths: 18,
    status: 'Improving',
    actionsTried: 3,
    actionsTotal: 5,
    lastActive: 'Today',
    assignedModules: ['mod-malnutrition', 'mod-feeding', 'mod-meals', 'mod-habits'],
    actionsList: [
      { title: 'Serve malunggay with tonight\'s dinner', tried: true, date: '2026-08-22' },
      { title: 'Prepare a thick, nutrient-rich porridge', tried: true, date: '2026-08-21' },
      { title: 'Wash hands before the next meal', tried: true, date: '2026-08-20' },
      { title: 'Add an affordable local protein', tried: false, date: null },
      { title: 'Offer a nutritious snack between meals', tried: false, date: null },
    ],
    notes: 'Active participant in feeding action self-reports. Child Liam shows steady weight improvement.',
  },
];

export const SEED_MODULES: NutritionModule[] = [
  {
    id: 'mod-malnutrition',
    number: 'Module 1',
    title: 'Understanding Child Malnutrition',
    version: 'v2.1',
    lessonsCount: 5,
    duration: '45 min',
    lastUpdated: 'Aug 15, 2026',
    status: 'published',
    image: '/images/module-malnutrition.jpg',
    description:
      'Learn the difference between wasting and underweight, and why the first 1,000 days matter most.',
    recommendedFoods: 'Malunggay, Itlog, Monggo, Kalabasa, Dilaw na Camote',
    feedingGuide:
      'Pakainin nang madalas gamit ang siksik-sustansyang pagkain. Isama ang berde at dilaw na gulay sa bawat pinggan.',
    lessons: [
      {
        title: 'Wasting vs Underweight: Understanding Growth Failure',
        titleFil: 'Pagkapayat vs Kulang sa Timbang: Pag-unawa sa Kakulangan sa Nutrisyon',
        content:
          'Wasting (labis na kapayatan batay sa MUAC at bigat) reflects acute weight loss, while underweight reflects low weight-for-age requiring timely catch-up feeding.',
        contentFil:
          'Ang wasting ay biglaang pagkapayat batay sa MUAC at katawan, samantalang ang underweight ay kulang na timbang para sa edad na kailangang mabawi sa tamang pagpapakain.',
      },
      {
        title: 'The First 1,000 Days Window',
        titleFil: 'Ang Unang 1,000 Araw ng Buhay',
        content:
          'From pregnancy until a child turns 2 years old, 80% of brain architecture develops. Good nutrition here protects lifelong health.',
        contentFil:
          'Mula pagbubuntis hanggang 2 taong gulang, nabubuo ang 80% ng utak ng bata. Ang wastong pagpapakain dito ay hindi na maibabalik kung mapalampas.',
      },
      {
        title: 'Micronutrient Deficiencies',
        titleFil: 'Kakulangan sa Bitamina at Mineral',
        content:
          'Iron, Vitamin A, and Zinc protect children from anemia, frequent colds, and slowed growth.',
        contentFil:
          'Ang Iron, Vitamin A, at Zinc mula sa malunggay, itlog, at isda ay nagpapalakas ng resistensya at tumutulong sa mabilis na paglaki.',
      },
      {
        title: 'Reading Child Growth Charts',
        titleFil: 'Pagbabasa ng Growth Chart ng Bata',
        content:
          'Monthly weighing during Operation Timbang helps health workers and parents catch weight faltering early.',
        contentFil:
          'Ang buwanang pagtitimbang at pagsukat ng tangkad ay tumutulong upang maagapan agad ang pagbagal ng paglaki ng bata.',
      },
      {
        title: 'Catch-up Growth Actions at Home',
        titleFil: 'Mga Hakbang para Makabawi sa Paglaki',
        content:
          'Adding one boiled egg, pounded dilis, or fresh malunggay leaves daily helps underweight children catch up.',
        contentFil:
          'Ang pagdaragdag ng isang itlog, dinurog na dilis, o sariwang dahon ng malunggay araw-araw ay mabisang pantulong sa pagbawi ng timbang.',
      },
    ],
    quiz: [
      {
        id: 'q1-1',
        question: 'What does being underweight or wasted indicate?',
        questionFil: 'Ano ang ipinapakita ng pagiging underweight o wasted sa bata?',
        options: [
          'Temporary mild fever',
          'Insufficient weight gain and nutrition needing catch-up feeding',
          'Eating too many vegetables',
        ],
        answerIndex: 1,
        explanation:
          'Underweight and wasting reflect insufficient weight and nutrient intake during the critical first 1,000 days.',
      },
      {
        id: 'q1-2',
        question: 'Why is nutrition before age 2 especially critical?',
        questionFil: 'Bakit mahalaga ang wastong nutrisyon bago mag-2 taong gulang?',
        options: [
          '80% of brain growth happens in the first 1,000 days',
          'Children stop eating solid food after age 2',
          'Weight cannot be measured after age 2',
        ],
        answerIndex: 0,
        explanation:
          'The first 1,000 days is the golden window for brain and linear growth.',
      },
    ],
  },
  {
    id: 'mod-feeding',
    number: 'Module 2',
    title: 'Complementary Feeding for Infants',
    version: 'v1.8',
    lessonsCount: 6,
    duration: '55 min',
    lastUpdated: 'Jul 30, 2026',
    status: 'published',
    image: '/images/module-complementary.jpg',
    description:
      'Step-by-step guidance on introducing thick, nutrient-rich foods at 6 months alongside continued breastfeeding.',
    recommendedFoods: 'Malapot na Lugaw na may Itlog at Malunggay, Minasang Kamote, Kalabasa',
    feedingGuide:
      'Simulan sa edad na 6 na buwan ang malapot na lugaw (hindi malabnaw) na may halong gulay at protina habang patuloy na nagpapasuso.',
    lessons: [
      {
        title: 'Exclusive Breastfeeding (0–6 Months)',
        titleFil: 'Eksklusibong Pagpapasuso (0–6 na Buwan)',
        content:
          'Give only breast milk for the first 6 months—no water, am (rice water), or solids—to prevent diarrhea and ensure complete nutrition.',
        contentFil:
          'Gatas ng ina lamang sa unang 6 na buwan. Huwag munang bigyan ng tubig o am upang maiwasan ang pagtatae at impeksyon.',
      },
      {
        title: 'Starting Solids at Exactly 6 Months',
        titleFil: 'Pagsisimula ng Pagkain sa 6 na Buwan',
        content:
          'Start with 2–3 tablespoons of thick porridge twice a day, slowly building up to half a cup.',
        contentFil:
          'Magsimula sa 2–3 kutsara ng malapot na pagkain 2 beses sa isang araw at unti-unting dagdagan hanggang kalahating tasa.',
      },
      {
        title: 'Thick Porridge vs Watery Lugaw',
        titleFil: 'Malapot na Lugaw vs Malabnaw na Sabaw',
        content:
          'Porridge should be thick enough to stay on the spoon without sliding off. Watery lugaw fills the stomach without enough energy.',
        contentFil:
          'Dapat malapot ang lugaw at hindi tumutulo agad sa kutsara. Ang malabnaw na lugaw ay puro tubig lamang at kulang sa sustansya.',
      },
      {
        title: 'Texture Progression (6–23 Months)',
        titleFil: 'Pagbabago ng Tekstura ng Pagkain',
        content:
          'Progress from smooth mashed foods (6–8 mo) to finely chopped finger foods (9–11 mo) to family meals (12–23 mo).',
        contentFil:
          'Mula sa dinurog na pagkain (6–8 buwan), patungo sa tinadtad (9–11 buwan), hanggang sa pagkaing pang-pamilya (12–23 buwan).',
      },
      {
        title: 'Safe Water & Clean Food Prep',
        titleFil: 'Malinis na Tubig at Paghahanda ng Pagkain',
        content:
          'Wash hands with soap before cooking and feeding, and boil drinking water for infants.',
        contentFil:
          'Maghugas ng kamay gamit ang sabon bago magluto at magpakain, at pakuluan ang tubig na iinumin ng sanggol.',
      },
      {
        title: 'Reading Hunger & Fullness Cues',
        titleFil: 'Pagbabasa ng Senyales ng Gutom at Kabusugan',
        content:
          'Watch for leaning forward (hungry) or turning away and closing the mouth (full).',
        contentFil:
          'Kapag lumilingon palayo o isinasara ang bibig, busog na ang bata; huwag pilitin.',
      },
    ],
    quiz: [
      {
        id: 'q2-1',
        question: 'How thick should complementary porridge be for a 7-month-old?',
        questionFil: 'Gaano dapat kalapot ang lugaw para sa 7-buwang sanggol?',
        options: [
          'Very watery like soup',
          'Thick enough to stay on the spoon',
          'Hard uncooked rice',
        ],
        answerIndex: 1,
        explanation:
          'Thick porridge stays on the spoon and packs dense energy and nutrients into a baby’s small stomach.',
      },
    ],
  },
  {
    id: 'mod-meals',
    number: 'Module 3',
    title: 'Affordable Nutrient-Dense Meals',
    version: 'v2.0',
    lessonsCount: 8,
    duration: '1 hr 10 min',
    lastUpdated: 'Aug 10, 2026',
    status: 'published',
    image: '/images/module-meals.jpg',
    description:
      'Prepare balanced Pinggang Pinoy meals under ₱95/day using Malunggay, Monggo, Kamote, Dilis, and Eggs.',
    recommendedFoods: 'Ginisang Monggo, Pounded Dilis, Malunggay, Kamote, Nilagang Itlog',
    feedingGuide:
      'Gamitin ang Pinggang Pinoy: Go (Kanin/Kamote), Grow (Itlog/Monggo/Dilis), at Glow (Malunggay/Kalabasa/Kangkong).',
    lessons: [
      {
        title: 'Pinggang Pinoy for Toddlers',
        titleFil: 'Pinggang Pinoy para sa Batang Lumalaki',
        content:
          'Combine Go (rice/kamote), Grow (egg, monggo, fish), and Glow (malunggay, squash, papaya) in every meal.',
        contentFil:
          'Pagsamahin ang Go (kanin/kamote), Grow (itlog, monggo, isda), at Glow (malunggay, kalabasa, papaya) sa bawat kainan.',
      },
      {
        title: 'Malunggay: Free Backyard Superfood',
        titleFil: 'Malunggay: Libreng Superfood sa Bakuran',
        content:
          'A handful of fresh malunggay leaves adds Vitamin A, Calcium, and Iron to lugaw, monggo, or soup.',
        contentFil:
          'Ang isang dakot ng malunggay ay nagbibigay ng Vitamin A, Calcium, at Iron sa lugaw o sabaw nang walang dagdag-gastos.',
      },
      {
        title: 'Monggo & Dilis Power Combo',
        titleFil: 'Monggo at Dilis para sa Protina at Calcium',
        content:
          'Mashing cooked monggo with pounded dried dilis delivers complete amino acids and bone-building calcium.',
        contentFil:
          'Ang dinurog na monggo na may pinulbos na dilis ay may kumpletong protina at calcium para sa malakas na buto.',
      },
      {
        title: 'One Egg a Day Strategy',
        titleFil: 'Isang Itlog Araw-Araw',
        content:
          'Eggs provide choline and high-quality protein proven to support healthy weight gain and child growth.',
        contentFil:
          'Ang itlog ay may choline at protinang tumutulong sa paglaki at pagtalino ng bata.',
      },
      {
        title: 'Vitamin-Rich Root Crops (Kamote)',
        titleFil: 'Dilaw na Kamote bilang Masustansyang Enerhiya',
        content:
          'Yellow sweet potato gives steady energy and beta-carotene (Vitamin A) for healthy eyes and immunity.',
        contentFil:
          'Ang dilaw na kamote ay mayaman sa enerhiya at Vitamin A na pampalinaw ng mata at panlaban sa sakit.',
      },
      {
        title: 'Stretching ₱95 Daily Food Budget',
        titleFil: 'Pagbabadyet ng ₱95 Bawat Araw',
        content:
          'Buy seasonal market vegetables, dried dilis, and legumes instead of expensive instant snacks.',
        contentFil:
          'Piliin ang mga gulay sa palengke, dilis, at monggo sa halip na mga sitsirya o instant noodles.',
      },
      {
        title: 'Nutrient-Preserving Cooking',
        titleFil: 'Tamang Pagluluto Upang Hindi Mawala ang Bitamina',
        content:
          'Add leafy greens like malunggay and kangkong during the last 2 minutes of simmering.',
        contentFil:
          'Ilagay ang dahon ng malunggay o kangkong sa huling 2 minuto ng pagluluto upang hindi masira ang bitamina.',
      },
      {
        title: 'Healthy Local Snacks',
        titleFil: 'Masusustansyang Meryenda',
        content:
          'Offer boiled saba banana with sesame seeds or mashed kamote with peanut butter instead of sweet biscuits.',
        contentFil:
          'Ihain ang nilagang saging na saba o kamote na may peanut butter sa halip na matatamis na biskwit.',
      },
    ],
    quiz: [
      {
        id: 'q3-1',
        question: 'When should malunggay leaves be added to simmering monggo or lugaw?',
        questionFil: 'Kailan dapat ilagay ang dahon ng malunggay sa nilulutong monggo o lugaw?',
        options: [
          'At the very beginning for 30 minutes',
          'During the last 2 minutes of cooking',
          'Never cook leafy greens',
        ],
        answerIndex: 1,
        explanation: 'Adding leafy greens in the last 2 minutes preserves heat-sensitive vitamins like Vitamin C and Folate.',
      },
    ],
  },
  {
    id: 'mod-habits',
    number: 'Module 4',
    title: 'Feeding Behaviors That Build Healthy Habits',
    version: 'v1.2',
    lessonsCount: 4,
    duration: '30 min',
    lastUpdated: 'Aug 20, 2026',
    status: 'published',
    image: '/images/module-habits.jpg',
    description:
      'Build calm, supportive mealtime routines, handle picky eating gently, and encourage joyful self-feeding.',
    recommendedFoods: 'Steamed Camote Sticks, Soft Saba Banana, Boiled Egg Wedges',
    feedingGuide:
      'Kausapin at ngitian ang bata habang kumakain. Iwasan ang cellphone o TV sa oras ng kainan.',
    lessons: [
      {
        title: 'Responsive & Supportive Feeding',
        titleFil: 'Mapagkalingang Pagpapakain',
        content:
          'Sit with your child, maintain eye contact, and encourage every bite patiently without forcing.',
        contentFil:
          'Umupo kasama ng bata, makipag-usap nang mahinahon, at purihin siya sa bawat subo.',
      },
      {
        title: 'Handling Picky Eating',
        titleFil: 'Pagharap sa Mapiling Pagkain',
        content:
          'Children often need 10–15 gentle exposures to a new vegetable before accepting it.',
        contentFil:
          'Minsan kailangan makita at matikman ng bata nang 10–15 beses ang bagong gulay bago niya ito magustuhan.',
      },
      {
        title: 'Screen-Free Family Meals',
        titleFil: 'Kainan nang Walang Cellphone o TV',
        content:
          'Removing screens helps toddlers focus on chewing and recognize natural fullness cues.',
        contentFil:
          'Mas nakapag-fofocus ang bata sa pagnguya at paglasap ng pagkain kapag walang gadgets sa hapag.',
      },
      {
        title: 'Safe Snacking & Portion Balance',
        titleFil: 'Tamang Oras ng Meryenda',
        content:
          'Space snacks 2 hours before main meals so your child arrives at lunch or dinner hungry.',
        contentFil:
          'Ibigay ang meryenda 2 oras bago ang pangunahing kainan upang magana pa rin siya sa tanghalian o hapunan.',
      },
    ],
    quiz: [
      {
        id: 'q4-1',
        question: 'What should a caregiver do if a child turns away and closes their mouth?',
        questionFil: 'Ano ang dapat gawin kung lumingon palayo at isinara ng bata ang bibig?',
        options: [
          'Force the spoon into their mouth',
          'Respect the fullness cue and pause calmly',
          'Give soda instead',
        ],
        answerIndex: 1,
        explanation: 'Respecting fullness cues builds healthy lifelong eating habits and reduces mealtime stress.',
      },
    ],
  },
  {
    id: 'mod-iycf-2026',
    number: 'Module 5',
    title: 'WHO Updated Child Nutrition Guidelines 2026',
    version: 'v1.0',
    lessonsCount: 3,
    duration: '25 min',
    lastUpdated: 'Aug 24, 2026',
    status: 'review',
    image: '/images/module-malnutrition.jpg',
    description:
      'Updated 2026 WHO infant and young child feeding guidelines and community nutrition screening standards.',
    recommendedFoods: 'Iron-fortified complementary foods, SQ-LNS, Animal-source proteins',
    feedingGuide:
      'Review against WHO IYCF 2026 and Philippine FNRI recommendations before publishing.',
    lessons: [
      {
        title: '2026 Anthropometric Screening Cutoffs',
        content: 'Updated weight-for-age and MUAC triage thresholds for barangay field workers.',
      },
      {
        title: 'Micronutrient Fortification Standards',
        content: 'Daily animal-source protein and iron-rich leaf integration for 6–23 month olds.',
      },
      {
        title: 'Rapid Referral Workflows',
        content: 'Coordinating moderate and severe acute cases from Barangay Health Stations to the MHO.',
      },
    ],
  },
];

export const SEED_TRY_AT_HOME: TryAtHomeActivity[] = [
  {
    id: 'tah-01',
    number: '01',
    category: 'Iron-rich foods',
    title: "Serve malunggay with tonight's dinner.",
    subtitle: 'Add washed leaves to lugaw, soup, or monggo.',
    instructions: 'Wash 1 handful of fresh malunggay leaves thoroughly and stir into simmering soup or lugaw during the last 2 minutes.',
  },
  {
    id: 'tah-02',
    number: '02',
    category: 'First foods',
    title: 'Prepare a thick, nutrient-rich porridge.',
    subtitle: 'The porridge should stay on the spoon.',
    instructions: 'Cook rice porridge thick enough that it stays on the spoon, then mix in mashed egg yolk or flaked fish.',
  },
  {
    id: 'tah-03',
    number: '03',
    category: 'Safe water and hygiene',
    title: 'Wash hands before the next meal.',
    subtitle: 'Use soap and clean running water.',
    instructions: 'Wash both caregiver and child hands with soap for 20 seconds before food preparation and feeding.',
  },
  {
    id: 'tah-04',
    number: '04',
    category: 'Hunger and fullness cues',
    title: "Let your child decide when they're full.",
    subtitle: 'Watch for turning away or closing the mouth.',
    instructions: 'Feed patiently and pause when your child slows down, turns away, or closes their mouth.',
  },
  {
    id: 'tah-05',
    number: '05',
    category: 'Planning on a budget',
    title: 'Add an affordable local protein.',
    subtitle: 'Choose egg, monggo, dilis, or sardines.',
    instructions: 'Include at least one budget-friendly Grow food (boiled egg, mashed monggo, or powdered dilis) in today’s meal.',
  },
  {
    id: 'tah-06',
    number: '06',
    category: 'Kamote and vegetables',
    title: 'Add an orange or dark green vegetable.',
    subtitle: 'Choose a locally available vegetable.',
    instructions: 'Steam yellow kamote, kalabasa, or kangkong and mash it alongside rice or porridge.',
  },
  {
    id: 'tah-07',
    number: '07',
    category: 'Responsive feeding',
    title: 'Keep mealtimes calm and supportive.',
    subtitle: 'Encourage your child without forcing bites.',
    instructions: 'Turn off screens, sit face-to-face with your child, and offer gentle encouragement.',
  },
  {
    id: 'tah-08',
    number: '08',
    category: 'Healthy snacking',
    title: 'Offer a nutritious snack between meals.',
    subtitle: 'Choose a safe, age-appropriate texture.',
    instructions: 'Serve mashed saba banana with peanut butter or ripe papaya instead of sweet biscuits.',
  },
  {
    id: 'tah-09',
    number: '09',
    category: 'Safe drinking water',
    title: 'Boil and store drinking water safely.',
    subtitle: 'Keep water covered in a clean container.',
    instructions: 'Bring drinking water to a rolling boil, cool in a covered clean pitcher, and use for baby drinks and purees.',
  },
  {
    id: 'tah-10',
    number: '10',
    category: 'Growth check-in',
    title: 'Track meal acceptance in your notes.',
    subtitle: 'Note favorite healthy foods for your Health Worker.',
    instructions: 'Observe which local foods your child finished eagerly and share the update during your next check-in.',
  },
];

export const SEED_ACTIVITY_LOGS: ActivityLog[] = [
  {
    id: 'log-1',
    activityId: 'tah-02',
    activityTitle: 'Prepare a thick, nutrient-rich porridge.',
    parentUserId: 'usr-2',
    parentName: 'Maria Santos',
    childId: 'ch-102',
    childName: 'Liam Santos',
    zone: 'Zone 1, Barangay Manguring',
    completedAt: '2026-08-22T08:30:00.000Z',
    completionDate: '2026-08-22',
    ingredientsUsed: 'Thick rice lugaw, mashed boiled egg yolk, malunggay leaves',
    childAcceptance: 'Finished full bowl',
    notes: 'Liam liked the thick texture with mashed egg yolk.',
    status: 'Evaluated',
    bhwFeedback: 'Great job, Maria! Thick lugaw with egg yolk gives strong protein and iron for Liam.',
    evaluatedBy: 'Nurse Ana Reyes',
  },
];

export const SEED_WEEKLY_MEALS: Record<string, MealItem[]> = {
  Monday: [
    {
      slot: 'Breakfast',
      title: 'Lugaw with malunggay and egg',
      nutrients: 'Iron · Protein · Folate',
      costPhp: 18,
      targetAge: '6–23 months',
      foodGroups: { go: 'Thick rice porridge', grow: 'Boiled egg yolk', glow: 'Chopped malunggay leaves' },
      ingredients: ['1/2 cup cooked thick lugaw', '1 hardboiled egg', '1 handful fresh malunggay leaves', '1/2 tsp cooking oil'],
      steps: ['Simmer thick rice porridge.', 'Stir in finely chopped malunggay for 2 minutes.', 'Top with mashed boiled egg yolk and a drop of oil.'],
    },
    {
      slot: 'Morning snack',
      title: 'Kamote with peanut butter',
      nutrients: 'Vitamin A · Healthy fats',
      costPhp: 12,
      targetAge: '8–23 months',
      foodGroups: { go: 'Yellow kamote', grow: 'Natural peanut butter', glow: 'Beta-carotene' },
      ingredients: ['1 small boiled yellow kamote', '1 tsp creamy unsweetened peanut butter'],
      steps: ['Mash warm boiled kamote with a fork.', 'Blend in peanut butter until smooth and easy to swallow.'],
    },
    {
      slot: 'Lunch',
      title: 'Sinigang na isda with kangkong',
      nutrients: 'Omega-3 · Vitamin C · Calcium',
      costPhp: 28,
      targetAge: '9–23 months',
      foodGroups: { go: 'Soft steamed rice', grow: 'Deboned fish (tilapia/bangus)', glow: 'Kangkong & tomato' },
      ingredients: ['2 tbsp flaked steamed fish (deboned)', '1/4 cup soft rice', 'Chopped kangkong & tomato broth'],
      steps: ['Check flaked fish carefully for any bones.', 'Serve with warm soft rice and finely chopped kangkong leaves.'],
    },
    {
      slot: 'Afternoon snack',
      title: 'Banana with sesame seeds',
      nutrients: 'Potassium · Zinc · Iron',
      costPhp: 11,
      targetAge: '8–23 months',
      foodGroups: { go: 'Ripe saba banana', grow: 'Toasted ground sesame seeds', glow: 'Natural fruit vitamins' },
      ingredients: ['1 ripe boiled saba banana', '1/2 tsp crushed toasted sesame seeds'],
      steps: ['Mash ripe boiled saba banana.', 'Sprinkle finely crushed sesame seeds for extra zinc and healthy fats.'],
    },
    {
      slot: 'Dinner',
      title: 'Monggo guisado with malunggay',
      nutrients: 'Protein · Iron · Folate',
      costPhp: 26,
      targetAge: '8–23 months',
      foodGroups: { go: 'Soft rice', grow: 'Mashed monggo & pounded dilis', glow: 'Malunggay & kalabasa' },
      ingredients: ['1/2 cup soft-boiled monggo', '1 tbsp pounded dried dilis', '1/2 cup malunggay leaves', 'Soft rice'],
      steps: ['Simmer monggo until very tender and mash lightly.', 'Stir in pounded dilis and fresh malunggay for 2 minutes.', 'Serve warm with soft rice.'],
    },
  ],
  Tuesday: [
    {
      slot: 'Breakfast',
      title: 'Champorado with powdered dilis & milk',
      nutrients: 'Calcium · Iron · Energy',
      costPhp: 19,
      targetAge: '9–23 months',
      foodGroups: { go: 'Malagkit rice', grow: 'Powdered dilis / milk', glow: 'Unsweetened cacao' },
      ingredients: ['1/2 cup cooked rice porridge', '1 tsp unsweetened tablea', '1 tbsp pounded dilis on side'],
      steps: ['Simmer rice until thick.', 'Serve warm with protein side.'],
    },
    {
      slot: 'Morning snack',
      title: 'Mashed ripe papaya',
      nutrients: 'Vitamin A · Vitamin C · Fiber',
      costPhp: 10,
      targetAge: '6–23 months',
      foodGroups: { go: 'Natural fruit sugars', grow: 'Breastmilk/water', glow: 'Ripe papaya' },
      ingredients: ['1/3 cup ripe papaya cubes'],
      steps: ['Mash ripe papaya smoothly with a clean fork.'],
    },
    {
      slot: 'Lunch',
      title: 'Tinola with chicken liver & kalabasa',
      nutrients: 'Heme Iron · Vitamin A · Protein',
      costPhp: 30,
      targetAge: '8–23 months',
      foodGroups: { go: 'Soft rice', grow: 'Minced chicken liver', glow: 'Kalabasa & malunggay' },
      ingredients: ['2 tbsp minced cooked chicken liver', '1/4 cup steamed kalabasa', 'Malunggay broth'],
      steps: ['Simmer kalabasa and chicken liver until tender.', 'Mash together with soft rice and broth.'],
    },
    {
      slot: 'Afternoon snack',
      title: 'Boiled egg yolk & kamote mash',
      nutrients: 'Choline · Vitamin A · Protein',
      costPhp: 14,
      targetAge: '6–23 months',
      foodGroups: { go: 'Yellow kamote', grow: 'Egg yolk', glow: 'Beta-carotene' },
      ingredients: ['1 boiled egg yolk', '1/3 cup mashed yellow kamote'],
      steps: ['Mash warm kamote and egg yolk with a little warm boiled water.'],
    },
    {
      slot: 'Dinner',
      title: 'Steamed tilapia flakes with squash puree',
      nutrients: 'Protein · Omega-3 · Vitamin A',
      costPhp: 22,
      targetAge: '6–23 months',
      foodGroups: { go: 'Soft rice', grow: 'Deboned tilapia', glow: 'Kalabasa puree' },
      ingredients: ['2 tbsp deboned steamed tilapia', '1/3 cup steamed kalabasa', '1/4 cup soft rice'],
      steps: ['Debone tilapia carefully.', 'Fold into warm mashed kalabasa and soft rice.'],
    },
  ],
};

export const LOCAL_SUPERFOODS = [
  {
    name: 'Malunggay (moringa)',
    category: 'Leafy greens',
    nutrients: 'Vitamin C · Calcium · Iron',
  },
  {
    name: 'Kamote (sweet potato)',
    category: 'Root vegetable',
    nutrients: 'Vitamin A · Vitamin C',
  },
  {
    name: 'Monggo (mung beans)',
    category: 'Legume',
    nutrients: 'Plant protein · Folate',
  },
];

export const SEED_ANNOUNCEMENTS: Announcement[] = [
  {
    id: 'ann-1',
    title: 'Community Nutrition Seminar — September 2026',
    category: 'Seminar',
    targetZones: 'All zones, Barangay Manguring',
    barangay: 'Barangay Manguring',
    content:
      'Nutrition seminar on infant and young child feeding, prevention, and complementary feeding. Health Workers will coordinate attendance with their groups.',
    eventDate: 'Sep 5, 2026',
    relayByDate: 'Aug 29',
    eventTime: '9:00 AM – 12:00 PM',
    location: 'Barangay Manguring Covered Court, Calabanga',
    deliveryMode: 'relay',
    relayedBarangays: {
      'Barangay Manguring': {
        relayedBy: 'Nurse Ana Reyes',
        relayedAt: '2026-08-26',
        relayNote: 'Please bring your child health booklet and arrive 15 minutes early.',
      },
    },
    status: 'relayed',
    relayedBy: 'Nurse Ana Reyes',
    relayedAt: '2026-08-26',
    relayNote: 'Please bring your child health booklet and arrive 15 minutes early.',
    authorName: 'Dr. Jose Lim',
    createdAt: '2026-08-25T08:00:00.000Z',
  },
  {
    id: 'ann-2',
    title: 'Monthly Weight Monitoring Drive — September',
    category: 'Reminder',
    targetZones: 'All zones, Barangay Manguring',
    barangay: 'Barangay Manguring',
    content:
      'Prioritize children flagged as at risk or underweight. Submit measurements by September 30.',
    eventDate: 'Sep 10, 2026',
    relayByDate: 'Sep 3',
    eventTime: '8:00 AM – 4:00 PM',
    location: 'Manguring Health Center, Zone 2',
    deliveryMode: 'relay',
    status: 'overdue',
    authorName: 'Dr. Jose Lim',
    createdAt: '2026-08-28T08:00:00.000Z',
  },
  {
    id: 'ann-3',
    title: 'Updated WHO IYCF Guidelines 2026 — Training',
    category: 'Update',
    targetZones: 'Zones 1–7',
    barangay: 'Barangay Manguring',
    content:
      'Health Workers will be briefed before content is shared with families.',
    eventDate: 'Sep 18, 2026',
    relayByDate: 'Sep 11',
    eventTime: '1:00 PM – 3:00 PM',
    location: 'Manguring Barangay Hall, Zone 4',
    deliveryMode: 'relay',
    status: 'overdue',
    authorName: 'Dr. Jose Lim',
    createdAt: '2026-09-02T08:00:00.000Z',
  },
];

export const SEED_REPORTS: MonthlyReport[] = [
  {
    id: 'rep-2026-08',
    reportId: 'REP-2026-08',
    barangay: 'Barangay Manguring',
    chwName: 'Nurse Ana Reyes',
    submittedDate: '2026-08-24',
    reportPeriod: 'August 2026',
    childGroup: 'All Zones (1-7)',
    totalChildren: 150,
    stuntedCount: 0,
    wastedCount: 5,
    underweightCount: 19,
    improvedCount: 42,
    stuntingRate: '0.0%',
    stuntingReductionAchieved: '0.0%',
    overdueFollowUps: 2,
    status: 'Verified & Approved',
    notes: 'August 2026 monthly Operation Timbang summary across Barangay Manguring Zones 1–7.',
  },
];

export const ZONE_OVERVIEW_STATS = [
  { zone: 'Zone 1', families: 38, critical: 3, rate: 64 },
  { zone: 'Zone 2', families: 24, critical: 4, rate: 56 },
  { zone: 'Zone 3', families: 31, critical: 5, rate: 55 },
  { zone: 'Zone 4', families: 22, critical: 2, rate: 68 },
  { zone: 'Zone 5', families: 26, critical: 3, rate: 62 },
  { zone: 'Zone 6', families: 19, critical: 2, rate: 66 },
  { zone: 'Zone 7', families: 18, critical: 2, rate: 63 },
];

export const MONTHLY_OUTCOMES_CHART = [
  { month: 'Mar', atRisk: 22, improving: 18 },
  { month: 'Apr', atRisk: 20, improving: 24 },
  { month: 'May', atRisk: 19, improving: 29 },
  { month: 'Jun', atRisk: 17, improving: 34 },
  { month: 'Jul', atRisk: 15, improving: 39 },
  { month: 'Aug', atRisk: 14, improving: 44 },
];
