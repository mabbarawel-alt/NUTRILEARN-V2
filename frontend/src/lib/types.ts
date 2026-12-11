export type UserRole = 'parent' | 'chw' | 'mho';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  displayRole?: string;
  relationship?: string;
  location: string;
  zone?: string;
  barangay: string;
  status: 'Active' | 'Inactive';
  lastLogin: string;
  registeredDate?: string;
  isSuperAdmin?: boolean;
  mustChangePassword?: boolean;
  passwordHash?: string;
  passwordSalt?: string;
  passwordAlgo?: string;
  passwordIterations?: number;
}

export interface GrowthRecord {
  id: string;
  recordDate: string;
  ageMonths?: number;
  weightKg: number;
  heightCm: number;
  muacCm?: number;
  statusNote?: string;
  recordedBy?: string;
}

export interface DewormingRecord {
  id: string;
  recordDate: string;
  notes: string;
}

export interface FollowUp {
  id: string;
  scheduledDate: string;
  guidance: string;
  status: 'Scheduled' | 'Done';
  completedDate?: string;
}

export type ChildNutritionStatus = 'Normal' | 'At Risk' | 'Wasted' | 'Underweight' | 'Improved';

export type CaseLifecycleStatus = 'Active' | 'Recovered' | 'Moved Out';

export interface Child {
  id: string;
  name: string;
  first_name?: string;
  last_name?: string;
  birthDate?: string;
  ageMonths: number;
  ageUnit?: 'Months' | 'Years';
  sex: 'Male' | 'Female';
  parentUserId?: string;
  parentName: string;
  parentPhone?: string;
  barangay: string;
  zone: string;
  heightCm: number;
  weightKg: number;
  muacCm?: number;
  muacMm: number;
  status: ChildNutritionStatus;
  hfaStatus?: string;
  wfaStatus?: string;
  wfhStatus?: string;
  muacStatus?: string;
  dewormingStatus: string;
  dewormingDate?: string;
  dewormingNextDate?: string;
  improved: boolean;
  submittedBy: string;
  lastAssessed: string;
  nextFollowUpDate?: string;
  notes: string;
  caseStatus?: CaseLifecycleStatus;
  caseClosedDate?: string;
  caseCloseNote?: string;
  transferredFrom?: string;
  transferredAt?: string;
  growthRecords?: GrowthRecord[];
  dewormingRecords?: DewormingRecord[];
  followUps?: FollowUp[];
  assignedModules?: string[];
  completedModules?: string[];
}

export interface FamilyActionItem {
  title: string;
  tried: boolean;
  date: string | null;
}

export interface ParentGroupFamily {
  id: string;
  parentName: string;
  parentEmail?: string;
  parentPhone?: string;
  barangay: string;
  zone: string;
  childId?: string;
  childName: string;
  childBirthDate?: string;
  childAgeMonths: number;
  status: 'Improving' | 'Stable' | 'Critical';
  actionsTried: number;
  actionsTotal: number;
  lastActive: string;
  assignedModules: string[];
  actionsList: FamilyActionItem[];
  notes?: string;
  caseStatus?: CaseLifecycleStatus;
  caseClosedDate?: string;
  caseCloseNote?: string;
  transferredFrom?: string;
  transferredAt?: string;
}

export interface LessonItem {
  title: string;
  titleFil?: string;
  content: string;
  contentFil?: string;
  icon?: string;
}

export interface QuizQuestion {
  id: string;
  question: string;
  questionFil?: string;
  options: string[];
  answerIndex: number;
  explanation: string;
}

export interface NutritionModule {
  id: string;
  number: string;
  title: string;
  version: string;
  lessonsCount: number;
  duration: string;
  lastUpdated: string;
  status: 'published' | 'review' | 'draft' | 'archived';
  description: string;
  image?: string;
  recommendedFoods?: string;
  feedingGuide?: string;
  lessons: LessonItem[];
  quiz?: QuizQuestion[];
}

export interface TryAtHomeActivity {
  id: string;
  number: string;
  category: string;
  title: string;
  subtitle: string;
  instructions: string;
}

export interface ActivityLog {
  id: string;
  activityId: string;
  activityTitle: string;
  parentUserId: string;
  parentName: string;
  childId?: string;
  childName?: string;
  zone?: string;
  completedAt: string;
  completionDate: string;
  ingredientsUsed?: string;
  childAcceptance?: string;
  notes?: string;
  status: 'Pending Review' | 'Evaluated';
  bhwFeedback?: string;
  evaluatedBy?: string;
}

export interface MealItem {
  slot: string;
  title: string;
  nutrients: string;
  costPhp: number;
  targetAge: string;
  ingredients: string[];
  steps: string[];
  foodGroups: {
    go: string;
    grow: string;
    glow: string;
  };
}

export interface Barangay {
  id: string;
  name: string;
  municipality: string;
  zoneCount: number;
  createdAt?: string;
}

export interface RelayReceipt {
  relayedBy: string;
  relayedAt: string;
  relayNote?: string;
}

export interface Announcement {
  id: string;
  title: string;
  category: 'Seminar' | 'Reminder' | 'Update' | 'Meeting';
  targetZones: string;
  barangay: string;
  content: string;
  eventDate: string;
  relayByDate: string;
  eventTime?: string;
  location?: string;
  deliveryMode?: 'relay' | 'direct';
  relayedBarangays?: Record<string, RelayReceipt>;
  status: 'pending' | 'relayed' | 'overdue';
  relayedBy?: string;
  relayedAt?: string;
  relayNote?: string;
  authorName: string;
  createdAt: string;
}

export interface MonthlyReport {
  id: string;
  reportId: string;
  barangay: string;
  chwName: string;
  submittedDate: string;
  reportPeriod: string;
  childGroup: string;
  totalChildren: number;
  stuntedCount?: number;
  wastedCount: number;
  underweightCount: number;
  improvedCount: number;
  stuntingRate?: string;
  stuntingReductionAchieved?: string;
  overdueFollowUps?: number;
  status: 'Pending Review' | 'Verified & Approved' | 'Needs Revision';
  notes: string;
}

export interface CorrectionRequest {
  id: string;
  childId: string;
  childName: string;
  barangay: string;
  assignedTo: string;
  message: string;
  requestedBy: string;
  requestedAt: string;
  status: 'Open' | 'Resolved';
}

export interface AuditLog {
  id: string;
  actor: string;
  action: string;
  category: string;
  details: string;
  createdAt: string;
}
