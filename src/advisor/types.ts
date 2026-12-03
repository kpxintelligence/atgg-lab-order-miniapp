export type AdvisorStep =
  | 'consent'
  | 'declined'
  | 'profile'
  | 'history'
  | 'budget'
  | 'result'
  | 'submitted'
  | 'red_flag_stop'
  | 'disabled';

export type SexOption = 'female' | 'male' | 'other';
export type AgeGroupOption = '18-29' | '30-39' | '40-49' | '50-59' | '60+';
export type PregnancyStatus = 'no' | 'yes_no_symptoms' | 'yes_with_symptoms' | 'unsure';
export type BudgetPreference = 'economy' | 'balanced' | 'comprehensive';

export interface RuleOption {
  id: string;
  label: string;
}

export interface RedFlagDefinition {
  id: string;
  category: 'medical' | 'self_harm';
  label: string;
}

export interface GeneralFaqItem {
  id: string;
  keywords: string[];
  answer: string;
}

export interface RecommendationRule {
  id: string;
  medicalReviewStatus: string;
  goals: string[];
  symptoms: string[];
  familyHistory?: string[];
  sex: SexOption[];
  ageGroups: AgeGroupOption[];
  tier: 'budget' | 'standard' | 'comprehensive' | 'consult';
  priority: number;
  codes: string[];
  reason: string;
}

export interface RulesConfig {
  version: string;
  medicalReviewStatus: string;
  reviewedBy: string | null;
  reviewedAt: string | null;
  preStartDisclaimer: string;
  emergencyMessages: {
    medical: string;
    selfHarm: string;
  };
  consultOnlyCodes: string[];
  consultOnlyCategories?: string[];
  goals: RuleOption[];
  commonSymptoms: RuleOption[];
  chronicConditionOptions: RuleOption[];
  medicationOptions: RuleOption[];
  familyHistoryOptions: RuleOption[];
  recentLabOptions: RuleOption[];
  redFlags: RedFlagDefinition[];
  generalFaqs: GeneralFaqItem[];
  rules: RecommendationRule[];
}

export interface AdvisorIntakeProfile {
  consented: boolean;
  age18Confirmed: boolean;
  sex: SexOption | null;
  ageGroup: AgeGroupOption | null;
  goals: string[];
  symptoms: string[];
  redFlagsSelected: string[];
  chronicConditions: string[];
  medications: string[];
  familyHistory: string[];
  pregnancy: PregnancyStatus;
  recentLabStatus: string;
  budgetBaht: number | null;
  preference: BudgetPreference;
}

export interface AdvisorRecommendationItem {
  code: string;
  nameTh: string;
  category: string;
  /** null for consult-only items (Requirement 4: no price shown for consult-only) */
  displayPrice: number | null;
  /** Authoritative catalog reference price for internal non-consult calculation only */
  referencePrice: number | null;
  specimen: string | null;
  testCount: number | null;
  tierLabel: 'ประหยัด' | 'แนะนำ' | 'ครบถ้วน' | 'ปรึกษาแพทย์ก่อน' | 'รอยืนยันราคา';
  reason: string;
  ruleId: string;
  medicalReviewStatus: string;
  overBudgetBy: number;
  priceHold: boolean;
  priceHoldLabel: string | null;
  excludedFromBudget: boolean;
  requiresDoctorConsultOnly: boolean;
  /** Always false in advisor result — must go through clinic confirmation first */
  canDirectOrder: false;
  /** Eligible to become cart/order ONLY AFTER clinic confirms referral */
  eligibleForClinicOrder: boolean;
  consultOnlyNotice: string | null;
}

export interface RedFlagAlert {
  triggered: boolean;
  category: 'medical' | 'self_harm' | 'both';
  matchedLabels: string[];
  messages: string[];
}

export interface AdvisorEvaluationResult {
  step: 'result' | 'red_flag_stop' | 'disabled';
  advisorEnabled: boolean;
  engineMode: 'rules-only';
  medicalReviewStatus: string;
  redFlagAlert: RedFlagAlert | null;
  recommendations: AdvisorRecommendationItem[];
  budgetNote: string | null;
  doctorSummary: string;
}

export type AdvisorReferralStatus =
  | 'pending_clinic_review'
  | 'confirmed'
  | 'converted_to_order'
  | 'declined';

export interface AdvisorReferralDraft {
  id: string;
  clinicId: string;
  clinicSlug: string;
  clinicName: string;
  status: AdvisorReferralStatus;
  medicalReviewStatus: string;
  budgetNote: string | null;
  doctorSummary: string;
  recommendations: AdvisorRecommendationItem[];
  eligibleCodes: string[];
  consultOnlyCodes: string[];
  priceHoldCodes: string[];
  createdAt: string;
  updatedAt: string;
  reviewedBy: string | null;
  reviewNote: string | null;
  convertedOrderId: string | null;
}
