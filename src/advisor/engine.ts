import type { CatalogItem, ClinicStorefront } from '../types';
import { getClinicSellingPrice } from '../lib/pricing';
import { isPriceHeld, PRICE_HOLD_BADGE } from '../lib/priceHold';
import rawRules from './rules.json';
import type {
  AdvisorEvaluationResult,
  AdvisorIntakeProfile,
  AdvisorRecommendationItem,
  RecommendationRule,
  RedFlagAlert,
  RulesConfig,
} from './types';

export const ADVISOR_RULES = rawRules as RulesConfig;

const CANCER_FAMILY_HISTORY_IDS = new Set([
  'breast_ovarian_cancer',
  'gi_colon_cancer',
  'other_cancer',
]);

export function createEmptyIntake(): AdvisorIntakeProfile {
  return {
    consented: false,
    age18Confirmed: false,
    sex: null,
    ageGroup: null,
    goals: [],
    symptoms: [],
    redFlagsSelected: [],
    chronicConditions: ['none'],
    medications: ['none'],
    familyHistory: ['none'],
    pregnancy: 'no',
    recentLabStatus: 'over_1y',
    budgetBaht: 5000,
    preference: 'balanced',
  };
}

export function evaluateRedFlags(
  intake: AdvisorIntakeProfile,
  rules: RulesConfig = ADVISOR_RULES
): RedFlagAlert | null {
  const selected = new Set<string>(intake.redFlagsSelected);
  if (intake.pregnancy === 'yes_with_symptoms') {
    selected.add('pregnancy_emergency');
  }
  if (selected.size === 0) return null;

  const matchedDefs = rules.redFlags.filter((rf) => selected.has(rf.id));
  if (matchedDefs.length === 0) return null;

  const hasMedical = matchedDefs.some((d) => d.category === 'medical');
  const hasSelfHarm = matchedDefs.some((d) => d.category === 'self_harm');

  const messages: string[] = [];
  if (hasSelfHarm) messages.push(rules.emergencyMessages.selfHarm);
  if (hasMedical) messages.push(rules.emergencyMessages.medical);

  return {
    triggered: true,
    category: hasMedical && hasSelfHarm ? 'both' : hasSelfHarm ? 'self_harm' : 'medical',
    matchedLabels: matchedDefs.map((d) => d.label),
    messages,
  };
}

interface ScoredCandidate {
  code: string;
  rule: RecommendationRule;
  score: number;
  item: CatalogItem;
  effectivePrice: number;
}

function tierToThai(tier: RecommendationRule['tier']): AdvisorRecommendationItem['tierLabel'] {
  if (tier === 'budget') return 'ประหยัด';
  if (tier === 'comprehensive') return 'ครบถ้วน';
  if (tier === 'consult') return 'ปรึกษาแพทย์ก่อน';
  return 'แนะนำ';
}

function pickUpToThreeDiverse(
  candidates: ScoredCandidate[],
  preference: AdvisorIntakeProfile['preference']
): ScoredCandidate[] {
  if (candidates.length <= 3) return candidates;

  const byScore = [...candidates].sort((a, b) => b.score - a.score || a.effectivePrice - b.effectivePrice);
  const byPriceAsc = [...candidates].sort((a, b) => a.effectivePrice - b.effectivePrice || b.score - a.score);
  const byPriceDesc = [...candidates].sort((a, b) => b.effectivePrice - a.effectivePrice || b.score - a.score);

  const selected: ScoredCandidate[] = [];
  const addUnique = (c: ScoredCandidate | undefined) => {
    if (!c) return;
    if (selected.some((s) => s.code === c.code)) return;
    selected.push(c);
  };

  if (preference === 'economy') {
    addUnique(byPriceAsc[0]);
    addUnique(byScore[0]);
    addUnique(byPriceAsc[1]);
  } else if (preference === 'comprehensive') {
    addUnique(byPriceDesc[0]);
    addUnique(byScore[0]);
    addUnique(byPriceAsc[0]);
  } else {
    addUnique(byScore[0]);
    addUnique(byPriceAsc[0]);
    addUnique(byPriceDesc[0]);
  }

  for (const c of byScore) {
    if (selected.length >= 3) break;
    addUnique(c);
  }
  return selected.slice(0, 3);
}

export function buildDoctorSummary(
  intake: AdvisorIntakeProfile,
  recommendations: AdvisorRecommendationItem[],
  redFlagAlert: RedFlagAlert | null,
  rules: RulesConfig = ADVISOR_RULES
): string {
  const sexMap: Record<string, string> = { female: 'หญิง', male: 'ชาย', other: 'ไม่ระบุ' };
  const pregMap: Record<string, string> = {
    no: 'ไม่ได้ตั้งครรภ์',
    yes_no_symptoms: 'ตั้งครรภ์ (ไม่มีอาการผิดปกติ)',
    yes_with_symptoms: 'ตั้งครรภ์ร่วมกับมีอาการผิดปกติ',
    unsure: 'ไม่แน่ใจ',
  };

  const labelLookup = (ids: string[], list: Array<{ id: string; label: string }>) => {
    if (ids.length === 0) return '-';
    return ids.map((id) => list.find((o) => o.id === id)?.label ?? id).join(', ');
  };

  const lines: string[] = [
    'ใบแนะนำเบื้องต้นสำหรับให้แพทย์/เจ้าหน้าที่คลินิกพิจารณา (ไม่มีชื่อ เลขบัตร หรือเบอร์โทร)',
    `สถานะตารางกฎ: ${rules.medicalReviewStatus} | สถานะใบแนะนำ: รอแพทย์/เจ้าหน้าที่คลินิกยืนยัน`,
    `ข้อมูลพื้นฐาน: เพศ ${intake.sex ? sexMap[intake.sex] : '-'} · ช่วงอายุ ${intake.ageGroup ?? '-'} ปี (ยืนยันอายุ 18 ปีขึ้นไป)`,
    `เป้าหมาย: ${labelLookup(intake.goals, rules.goals)}`,
    `อาการที่เลือก: ${labelLookup(intake.symptoms, rules.commonSymptoms)}`,
    `โรคประจำตัว: ${labelLookup(intake.chronicConditions, rules.chronicConditionOptions)}`,
    `ยาประจำ: ${labelLookup(intake.medications, rules.medicationOptions)}`,
    `ประวัติครอบครัว: ${labelLookup(intake.familyHistory, rules.familyHistoryOptions)}`,
    `สถานะตั้งครรภ์: ${pregMap[intake.pregnancy] ?? '-'}`,
    `ผลตรวจล่าสุด: ${rules.recentLabOptions.find((o) => o.id === intake.recentLabStatus)?.label ?? '-'}`,
    `งบประมาณ: ${
      intake.budgetBaht === null
        ? 'ไม่จำกัดงบ'
        : `ไม่เกิน ${intake.budgetBaht.toLocaleString('th-TH')} บาท`
    }`,
  ];

  if (redFlagAlert?.triggered) {
    lines.push(`สัญญาณอันตรายที่แจ้ง: ${redFlagAlert.matchedLabels.join(', ')}`);
    lines.push('คำแนะนำระบบ: หยุดการเลือกชุดตรวจและแนะนำพบแพทย์ทันที / โทร 1669');
  } else if (recommendations.length > 0) {
    lines.push('รายการในใบแนะนำจากตารางกฎ:');
    for (const rec of recommendations) {
      if (rec.requiresDoctorConsultOnly) {
        const holdTag = rec.priceHold ? ` [${PRICE_HOLD_BADGE} · ไม่นำมาคิดรวมงบ]` : '';
        lines.push(`- ${rec.nameTh} (${rec.code}) [แนะนำให้นัดปรึกษาแพทย์ก่อน]${holdTag}`);
      } else {
        const pricePart =
          rec.displayPrice !== null
            ? ` ราคา ${rec.displayPrice.toLocaleString('th-TH')} บาท`
            : '';
        const overTag =
          !rec.excludedFromBudget && rec.overBudgetBy > 0
            ? ` (เกินงบ ${rec.overBudgetBy.toLocaleString('th-TH')} บาท)`
            : '';
        lines.push(`- ${rec.nameTh} (${rec.code})${pricePart}${overTag}`);
      }
    }
  }

  lines.push(`หมายเหตุ: ${rules.preStartDisclaimer}`);
  return lines.join('\n');
}

/**
 * 100% deterministic rules-only advisor engine (ZERO LLM / ZERO network / ZERO disk writes).
 */
export function evaluateAdvisor(
  intake: AdvisorIntakeProfile,
  catalogItems: CatalogItem[],
  activeClinic: ClinicStorefront,
  options: { advisorEnabled?: boolean; rules?: RulesConfig } = {}
): AdvisorEvaluationResult {
  const rules = options.rules ?? ADVISOR_RULES;
  const advisorEnabled = options.advisorEnabled ?? true;

  if (!advisorEnabled) {
    return {
      step: 'disabled',
      advisorEnabled: false,
      engineMode: 'rules-only',
      medicalReviewStatus: rules.medicalReviewStatus,
      redFlagAlert: null,
      recommendations: [],
      budgetNote: null,
      doctorSummary: '',
    };
  }

  const redFlagAlert = evaluateRedFlags(intake, rules);
  if (redFlagAlert?.triggered) {
    return {
      step: 'red_flag_stop',
      advisorEnabled: true,
      engineMode: 'rules-only',
      medicalReviewStatus: rules.medicalReviewStatus,
      redFlagAlert,
      recommendations: [],
      budgetNote: null,
      doctorSummary: buildDoctorSummary(intake, [], redFlagAlert, rules),
    };
  }

  const catalogMap = new Map(catalogItems.map((it) => [it.code, it]));
  const effectiveGoals = intake.goals.length > 0 ? intake.goals : ['general_checkup'];
  const consultOnlySet = new Set(rules.consultOnlyCodes);
  const consultOnlyCategorySet = new Set(
    rules.consultOnlyCategories ?? ['ยีนและพันธุกรรม', 'สารบ่งชี้มะเร็ง']
  );
  const hasExplicitCancerContext =
    effectiveGoals.includes('cancer_family') ||
    intake.familyHistory.some((fh) => CANCER_FAMILY_HISTORY_IDS.has(fh));

  const candidateByCode = new Map<string, ScoredCandidate>();

  for (const rule of rules.rules) {
    if (intake.sex && !rule.sex.includes(intake.sex)) continue;
    if (intake.ageGroup && !rule.ageGroups.includes(intake.ageGroup)) continue;

    const goalHits = rule.goals.filter((g) => effectiveGoals.includes(g)).length;
    const symptomHits = rule.symptoms.filter(
      (s) => s !== 'none' && intake.symptoms.includes(s)
    ).length;
    const familyHits = (rule.familyHistory ?? []).filter((fh) =>
      intake.familyHistory.includes(fh)
    ).length;

    if (goalHits === 0 && symptomHits === 0 && familyHits === 0) continue;

    let score = rule.priority + goalHits * 35 + symptomHits * 20 + familyHits * 30;
    if (intake.preference === 'economy' && rule.tier === 'budget') score += 18;
    if (intake.preference === 'comprehensive' && rule.tier === 'comprehensive') score += 18;
    if (intake.preference === 'balanced' && rule.tier === 'standard') score += 12;

    for (const code of rule.codes) {
      const item = catalogMap.get(code);
      if (!item) continue;
      if (item.category === 'สารบ่งชี้มะเร็ง' && !hasExplicitCancerContext) continue;

      const held = isPriceHeld(item.code);
      const effectivePrice = held ? item.price : getClinicSellingPrice(activeClinic, item);
      const existing = candidateByCode.get(code);
      if (!existing || score > existing.score) {
        candidateByCode.set(code, { code, rule, score, item, effectivePrice });
      }
    }
  }

  if (candidateByCode.size === 0) {
    const fallbackRule = rules.rules.find((r) => r.codes.includes('ATG-C01')) ?? rules.rules[0];
    const fallbackItem = fallbackRule ? catalogMap.get(fallbackRule.codes[0]!) : undefined;
    if (fallbackRule && fallbackItem) {
      candidateByCode.set(fallbackItem.code, {
        code: fallbackItem.code,
        rule: fallbackRule,
        score: fallbackRule.priority,
        item: fallbackItem,
        effectivePrice: getClinicSellingPrice(activeClinic, fallbackItem),
      });
    }
  }

  const allCandidates = Array.from(candidateByCode.values()).sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.effectivePrice - b.effectivePrice;
  });

  const isConsultCand = (c: ScoredCandidate) =>
    consultOnlySet.has(c.code) || consultOnlyCategorySet.has(c.item.category);

  const budget = intake.budgetBaht;
  let picked: ScoredCandidate[] = [];
  let budgetNote: string | null = null;

  if (budget === null) {
    picked = pickUpToThreeDiverse(allCandidates, intake.preference);
    budgetNote = 'แสดง 1–3 ตัวเลือกตามเป้าหมาย (ไม่จำกัดงบประมาณ)';
  } else {
    // Price-held items (G05/G06) AND consult-only items (no price shown) are excluded from numeric budget spend
    const pricedCandidates = allCandidates.filter((c) => !isPriceHeld(c.code) && !isConsultCand(c));
    const nonBudgetedCandidates = allCandidates.filter((c) => isPriceHeld(c.code) || isConsultCand(c));
    const pricedWithinBudget = pricedCandidates.filter((c) => c.effectivePrice <= budget);

    if (pricedWithinBudget.length > 0) {
      picked = pickUpToThreeDiverse(
        [...pricedWithinBudget, ...nonBudgetedCandidates],
        intake.preference
      );
      budgetNote = `รายการที่ประเมินราคาได้อยู่ในงบไม่เกิน ${budget.toLocaleString('th-TH')} บาท`;
    } else if (pricedCandidates.length > 0) {
      const cheapestPriced = [...pricedCandidates]
        .sort((a, b) => a.effectivePrice - b.effectivePrice || b.score - a.score)
        .slice(0, 2);
      picked = [...cheapestPriced, ...nonBudgetedCandidates].slice(0, 3);
      const minOverage = cheapestPriced[0] ? cheapestPriced[0].effectivePrice - budget : 0;
      budgetNote = `ไม่มีรายการที่ประเมินราคาได้ภายใต้งบ ${budget.toLocaleString(
        'th-TH'
      )} บาท รายการที่ใกล้เคียงที่สุดเกินงบ ${minOverage.toLocaleString('th-TH')} บาท`;
    } else {
      picked = nonBudgetedCandidates.slice(0, 3);
      budgetNote = 'รายการที่ตรงเป้าหมายเป็นกลุ่มปรึกษาแพทย์ก่อนหรือรอยืนยันราคา จึงยังไม่นำมาคิดรวมงบ';
    }
  }

  const recommendations: AdvisorRecommendationItem[] = picked.map((cand) => {
    const authoritative = catalogMap.get(cand.code)!;
    const priceHold = isPriceHeld(authoritative.code);
    const requiresDoctorConsultOnly =
      consultOnlySet.has(authoritative.code) || consultOnlyCategorySet.has(authoritative.category);
    const excludedFromBudget = priceHold || requiresDoctorConsultOnly;

    const overBudgetBy =
      !excludedFromBudget && budget !== null && cand.effectivePrice > budget
        ? cand.effectivePrice - budget
        : 0;

    // Max 1 badge per row: priceHold -> 'รอยืนยันราคา'; consult-only -> 'ปรึกษาแพทย์ก่อน' (NEVER 'ประหยัด')
    let tierLabel: AdvisorRecommendationItem['tierLabel'] = tierToThai(cand.rule.tier);
    if (priceHold) {
      tierLabel = (PRICE_HOLD_BADGE as AdvisorRecommendationItem['tierLabel']) || 'รอยืนยันราคา';
    } else if (requiresDoctorConsultOnly) {
      tierLabel = 'ปรึกษาแพทย์ก่อน';
    }

    return {
      code: authoritative.code,
      nameTh: authoritative.nameTh,
      category: authoritative.category,
      // Requirement 4: consult-only items show NO price and NO add button
      displayPrice: requiresDoctorConsultOnly ? null : cand.effectivePrice,
      referencePrice: requiresDoctorConsultOnly ? null : authoritative.price,
      specimen: authoritative.specimen,
      testCount: authoritative.testCount,
      tierLabel,
      reason: cand.rule.reason,
      ruleId: cand.rule.id,
      medicalReviewStatus: cand.rule.medicalReviewStatus,
      overBudgetBy,
      priceHold,
      priceHoldLabel: priceHold ? PRICE_HOLD_BADGE : null,
      excludedFromBudget,
      requiresDoctorConsultOnly,
      canDirectOrder: false,
      eligibleForClinicOrder: !requiresDoctorConsultOnly && !priceHold,
      consultOnlyNotice: requiresDoctorConsultOnly ? 'แนะนำให้นัดปรึกษาแพทย์ก่อน' : null,
    };
  });

  if (
    recommendations.some((r) => r.priceHold) &&
    budgetNote &&
    !budgetNote.includes('รอยืนยันราคา')
  ) {
    budgetNote = `${budgetNote} (ไม่นำราคารายการที่รอยืนยันราคาไปคิดรวมงบ)`;
  }

  return {
    step: 'result',
    advisorEnabled: true,
    engineMode: 'rules-only',
    medicalReviewStatus: rules.medicalReviewStatus,
    redFlagAlert: null,
    recommendations,
    budgetNote,
    doctorSummary: buildDoctorSummary(intake, recommendations, null, rules),
  };
}
