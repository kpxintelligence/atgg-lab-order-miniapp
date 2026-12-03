import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const RULES_PATH = path.join(ROOT_DIR, 'src', 'advisor', 'rules.json');
const CATALOG_PATH = path.join(ROOT_DIR, 'src', 'data', 'catalog.json');
const PRICE_HOLD_PATH = path.join(ROOT_DIR, 'src', 'data', 'priceHoldConfig.json');

const CANCER_FAMILY_HISTORY_IDS = new Set([
  'breast_ovarian_cancer',
  'gi_colon_cancer',
  'other_cancer',
]);

// Strictly in-memory referral store (NEVER written to disk — mock prototype only)
const inMemoryReferrals = [];
let referralSeq = 1;

export function isAdvisorEnabled() {
  return process.env.ADVISOR_ENABLED !== 'false' && process.env.KILL_SWITCH !== 'true';
}

export function loadAdvisorRules() {
  return JSON.parse(fs.readFileSync(RULES_PATH, 'utf-8'));
}

export function loadPriceHoldConfig() {
  const parsed = JSON.parse(fs.readFileSync(PRICE_HOLD_PATH, 'utf-8'));
  return {
    badgeLabel: String(parsed.badgeLabel || 'รอยืนยันราคา'),
    notice: String(
      parsed.notice || 'รายการนี้อยู่ระหว่างยืนยันราคากับ ATGenes จึงยังไม่เปิดให้สั่งซื้อ'
    ),
    heldCodes: new Set(Array.isArray(parsed.heldCodes) ? parsed.heldCodes : []),
  };
}

function loadCatalogMap() {
  const catalog = JSON.parse(fs.readFileSync(CATALOG_PATH, 'utf-8'));
  return new Map(catalog.items.map((it) => [it.code, it]));
}

function tierToThai(tier) {
  if (tier === 'budget') return 'ประหยัด';
  if (tier === 'comprehensive') return 'ครบถ้วน';
  if (tier === 'consult') return 'ปรึกษาแพทย์ก่อน';
  return 'แนะนำ';
}

export function evaluateRedFlagsServer(intake, rules) {
  const selected = new Set(Array.isArray(intake.redFlagsSelected) ? intake.redFlagsSelected : []);
  if (intake.pregnancy === 'yes_with_symptoms') {
    selected.add('pregnancy_emergency');
  }
  if (selected.size === 0) return null;

  const matchedDefs = rules.redFlags.filter((rf) => selected.has(rf.id));
  if (matchedDefs.length === 0) return null;

  const hasMedical = matchedDefs.some((d) => d.category === 'medical');
  const hasSelfHarm = matchedDefs.some((d) => d.category === 'self_harm');

  const messages = [];
  if (hasSelfHarm) messages.push(rules.emergencyMessages.selfHarm);
  if (hasMedical) messages.push(rules.emergencyMessages.medical);

  return {
    triggered: true,
    category: hasMedical && hasSelfHarm ? 'both' : hasSelfHarm ? 'self_harm' : 'medical',
    matchedLabels: matchedDefs.map((d) => d.label),
    messages,
  };
}

function pickUpToThree(candidates, preference) {
  if (candidates.length <= 3) return candidates;
  const byScore = [...candidates].sort((a, b) => b.score - a.score || a.effectivePrice - b.effectivePrice);
  const byPriceAsc = [...candidates].sort((a, b) => a.effectivePrice - b.effectivePrice || b.score - a.score);
  const byPriceDesc = [...candidates].sort((a, b) => b.effectivePrice - a.effectivePrice || b.score - a.score);

  const selected = [];
  const addUnique = (c) => {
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

export function evaluateAdvisorServer(intake, clinic = null) {
  const rules = loadAdvisorRules();
  const enabled = isAdvisorEnabled();

  if (!enabled) {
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

  const redFlagAlert = evaluateRedFlagsServer(intake, rules);
  if (redFlagAlert?.triggered) {
    return {
      step: 'red_flag_stop',
      advisorEnabled: true,
      engineMode: 'rules-only',
      medicalReviewStatus: rules.medicalReviewStatus,
      redFlagAlert,
      recommendations: [],
      budgetNote: null,
      doctorSummary: `สัญญาณอันตรายที่แจ้ง: ${redFlagAlert.matchedLabels.join(', ')} — หยุดการแนะนำและแจ้งโทร 1669 / 1323`,
    };
  }

  const catalogMap = loadCatalogMap();
  const priceHold = loadPriceHoldConfig();
  const consultOnlySet = new Set(rules.consultOnlyCodes || []);
  const consultOnlyCatSet = new Set(
    rules.consultOnlyCategories || ['ยีนและพันธุกรรม', 'สารบ่งชี้มะเร็ง']
  );

  const goals = Array.isArray(intake.goals) && intake.goals.length > 0 ? intake.goals : ['general_checkup'];
  const symptoms = Array.isArray(intake.symptoms) ? intake.symptoms : [];
  const familyHistory = Array.isArray(intake.familyHistory) ? intake.familyHistory : [];
  const hasExplicitCancerContext =
    goals.includes('cancer_family') || familyHistory.some((fh) => CANCER_FAMILY_HISTORY_IDS.has(fh));

  const overrides = clinic?.pricingOverrides || {};
  const candidateByCode = new Map();

  for (const rule of rules.rules) {
    if (intake.sex && !rule.sex.includes(intake.sex)) continue;
    if (intake.ageGroup && !rule.ageGroups.includes(intake.ageGroup)) continue;

    const goalHits = rule.goals.filter((g) => goals.includes(g)).length;
    const symptomHits = rule.symptoms.filter((s) => s !== 'none' && symptoms.includes(s)).length;
    const familyHits = (rule.familyHistory || []).filter((fh) => familyHistory.includes(fh)).length;
    if (goalHits === 0 && symptomHits === 0 && familyHits === 0) continue;

    let score = rule.priority + goalHits * 35 + symptomHits * 20 + familyHits * 30;
    if (intake.preference === 'economy' && rule.tier === 'budget') score += 18;
    if (intake.preference === 'comprehensive' && rule.tier === 'comprehensive') score += 18;
    if (intake.preference === 'balanced' && rule.tier === 'standard') score += 12;

    for (const code of rule.codes) {
      const item = catalogMap.get(code);
      if (!item) continue;
      if (item.category === 'สารบ่งชี้มะเร็ง' && !hasExplicitCancerContext) continue;

      const held = priceHold.heldCodes.has(code);
      const ov = overrides[code];
      const effectivePrice =
        !held && ov && typeof ov.clinicPrice === 'number' && ov.clinicPrice > 0
          ? ov.clinicPrice
          : item.price;

      const existing = candidateByCode.get(code);
      if (!existing || score > existing.score) {
        candidateByCode.set(code, { code, rule, score, item, effectivePrice });
      }
    }
  }

  if (candidateByCode.size === 0) {
    const fallbackRule = rules.rules.find((r) => r.codes.includes('ATG-C01')) || rules.rules[0];
    const fallbackItem = fallbackRule ? catalogMap.get(fallbackRule.codes[0]) : null;
    if (fallbackRule && fallbackItem) {
      candidateByCode.set(fallbackItem.code, {
        code: fallbackItem.code,
        rule: fallbackRule,
        score: fallbackRule.priority,
        item: fallbackItem,
        effectivePrice: fallbackItem.price,
      });
    }
  }

  const allCandidates = Array.from(candidateByCode.values()).sort(
    (a, b) => b.score - a.score || a.effectivePrice - b.effectivePrice
  );

  const isConsult = (c) => consultOnlySet.has(c.code) || consultOnlyCatSet.has(c.item.category);
  const budget = intake.budgetBaht === null || intake.budgetBaht === undefined ? null : Number(intake.budgetBaht);

  let picked = [];
  let budgetNote = null;

  if (budget === null || !Number.isFinite(budget)) {
    picked = pickUpToThree(allCandidates, intake.preference || 'balanced');
    budgetNote = 'แสดง 1–3 ตัวเลือกตามเป้าหมาย (ไม่จำกัดงบประมาณ)';
  } else {
    const priced = allCandidates.filter((c) => !priceHold.heldCodes.has(c.code) && !isConsult(c));
    const nonBudgeted = allCandidates.filter((c) => priceHold.heldCodes.has(c.code) || isConsult(c));
    const within = priced.filter((c) => c.effectivePrice <= budget);

    if (within.length > 0) {
      picked = pickUpToThree([...within, ...nonBudgeted], intake.preference || 'balanced');
      budgetNote = `รายการที่ประเมินราคาได้อยู่ในงบไม่เกิน ${budget.toLocaleString('th-TH')} บาท`;
    } else if (priced.length > 0) {
      const cheapest = [...priced]
        .sort((a, b) => a.effectivePrice - b.effectivePrice || b.score - a.score)
        .slice(0, 2);
      picked = [...cheapest, ...nonBudgeted].slice(0, 3);
      const over = cheapest[0] ? cheapest[0].effectivePrice - budget : 0;
      budgetNote = `ไม่มีรายการที่ประเมินราคาได้ภายใต้งบ ${budget.toLocaleString('th-TH')} บาท รายการที่ใกล้เคียงที่สุดเกินงบ ${over.toLocaleString('th-TH')} บาท`;
    } else {
      picked = nonBudgeted.slice(0, 3);
      budgetNote = 'รายการที่ตรงเป้าหมายเป็นกลุ่มปรึกษาแพทย์ก่อนหรือรอยืนยันราคา จึงยังไม่นำมาคิดรวมงบ';
    }
  }

  const recommendations = picked.map((cand) => {
    const authoritative = catalogMap.get(cand.code);
    const isHeld = priceHold.heldCodes.has(authoritative.code);
    const requiresDoctorConsultOnly =
      consultOnlySet.has(authoritative.code) || consultOnlyCatSet.has(authoritative.category);
    const excludedFromBudget = isHeld || requiresDoctorConsultOnly;
    const overBudgetBy =
      !excludedFromBudget && budget !== null && Number.isFinite(budget) && cand.effectivePrice > budget
        ? cand.effectivePrice - budget
        : 0;

    let tierLabel = tierToThai(cand.rule.tier);
    if (isHeld) tierLabel = priceHold.badgeLabel;
    else if (requiresDoctorConsultOnly) tierLabel = 'ปรึกษาแพทย์ก่อน';

    return {
      code: authoritative.code,
      nameTh: authoritative.nameTh,
      category: authoritative.category,
      displayPrice: requiresDoctorConsultOnly ? null : cand.effectivePrice,
      referencePrice: requiresDoctorConsultOnly ? null : authoritative.price,
      specimen: authoritative.specimen,
      testCount: authoritative.testCount,
      tierLabel,
      reason: cand.rule.reason,
      ruleId: cand.rule.id,
      medicalReviewStatus: cand.rule.medicalReviewStatus,
      overBudgetBy,
      priceHold: isHeld,
      priceHoldLabel: isHeld ? priceHold.badgeLabel : null,
      excludedFromBudget,
      requiresDoctorConsultOnly,
      canDirectOrder: false,
      eligibleForClinicOrder: !requiresDoctorConsultOnly && !isHeld,
      consultOnlyNotice: requiresDoctorConsultOnly ? 'แนะนำให้นัดปรึกษาแพทย์ก่อน' : null,
    };
  });

  if (recommendations.some((r) => r.priceHold) && budgetNote && !budgetNote.includes('รอยืนยันราคา')) {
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
    doctorSummary: `ใบแนะนำเบื้องต้นจากตารางกฎ (${rules.medicalReviewStatus}) — จำนวน ${recommendations.length} รายการ (รอแพทย์/เจ้าหน้าที่คลินิกยืนยัน)`,
  };
}

export function listReferrals(clinicSlug) {
  const filtered = clinicSlug
    ? inMemoryReferrals.filter((r) => r.clinicSlug === clinicSlug)
    : [...inMemoryReferrals];
  return filtered.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export function getReferralById(id) {
  return inMemoryReferrals.find((r) => r.id === id) || null;
}

export function createReferralDraft({ clinic, recommendations, budgetNote, doctorSummary }) {
  const rules = loadAdvisorRules();
  const catalogMap = loadCatalogMap();
  const priceHold = loadPriceHoldConfig();
  const consultOnlySet = new Set(rules.consultOnlyCodes || []);
  const consultOnlyCatSet = new Set(
    rules.consultOnlyCategories || ['ยีนและพันธุกรรม', 'สารบ่งชี้มะเร็ง']
  );

  // Re-validate every recommendation against authoritative catalog & guardrails
  const sanitizedRecs = [];
  for (const rec of recommendations) {
    const authoritative = catalogMap.get(rec.code);
    if (!authoritative) continue;
    const isHeld = priceHold.heldCodes.has(authoritative.code);
    const requiresDoctorConsultOnly =
      consultOnlySet.has(authoritative.code) || consultOnlyCatSet.has(authoritative.category);
    const ov = clinic?.pricingOverrides?.[authoritative.code];
    const effectivePrice =
      !isHeld && ov && typeof ov.clinicPrice === 'number' && ov.clinicPrice > 0
        ? ov.clinicPrice
        : authoritative.price;

    sanitizedRecs.push({
      code: authoritative.code,
      nameTh: authoritative.nameTh,
      category: authoritative.category,
      displayPrice: requiresDoctorConsultOnly ? null : effectivePrice,
      referencePrice: requiresDoctorConsultOnly ? null : authoritative.price,
      specimen: authoritative.specimen,
      testCount: authoritative.testCount,
      tierLabel: isHeld
        ? priceHold.badgeLabel
        : requiresDoctorConsultOnly
          ? 'ปรึกษาแพทย์ก่อน'
          : rec.tierLabel || 'แนะนำ',
      reason: String(rec.reason || '').slice(0, 300),
      ruleId: String(rec.ruleId || 'rule-validated'),
      medicalReviewStatus: rules.medicalReviewStatus,
      overBudgetBy: Number(rec.overBudgetBy || 0),
      priceHold: isHeld,
      priceHoldLabel: isHeld ? priceHold.badgeLabel : null,
      excludedFromBudget: isHeld || requiresDoctorConsultOnly,
      requiresDoctorConsultOnly,
      canDirectOrder: false,
      eligibleForClinicOrder: !requiresDoctorConsultOnly && !isHeld,
      consultOnlyNotice: requiresDoctorConsultOnly ? 'แนะนำให้นัดปรึกษาแพทย์ก่อน' : null,
    });
  }

  const nowIso = new Date().toISOString();
  const id = `REF-${String(referralSeq++).padStart(4, '0')}`;
  const draft = {
    id,
    clinicId: clinic.clinicId,
    clinicSlug: clinic.slug,
    clinicName: clinic.name,
    status: 'pending_clinic_review',
    medicalReviewStatus: rules.medicalReviewStatus,
    budgetNote: budgetNote ? String(budgetNote).slice(0, 300) : null,
    doctorSummary: String(doctorSummary || '').slice(0, 3000),
    recommendations: sanitizedRecs,
    eligibleCodes: sanitizedRecs.filter((r) => r.eligibleForClinicOrder).map((r) => r.code),
    consultOnlyCodes: sanitizedRecs.filter((r) => r.requiresDoctorConsultOnly).map((r) => r.code),
    priceHoldCodes: sanitizedRecs.filter((r) => r.priceHold).map((r) => r.code),
    createdAt: nowIso,
    updatedAt: nowIso,
    reviewedBy: null,
    reviewNote: null,
    convertedOrderId: null,
  };

  inMemoryReferrals.unshift(draft);
  if (inMemoryReferrals.length > 100) {
    inMemoryReferrals.length = 100;
  }
  return draft;
}

export function confirmReferralDraft(id, { reviewedBy, reviewNote }) {
  const ref = getReferralById(id);
  if (!ref) return null;
  ref.status = 'confirmed';
  ref.reviewedBy = String(reviewedBy || 'แพทย์/เจ้าหน้าที่คลินิก (สมมติ)').trim().slice(0, 120);
  ref.reviewNote = String(reviewNote || 'แพทย์/เจ้าหน้าที่คลินิกตรวจสอบและยืนยันใบแนะนำแล้ว').trim().slice(0, 300);
  ref.updatedAt = new Date().toISOString();
  return ref;
}

export function declineReferralDraft(id, { reviewedBy, reviewNote }) {
  const ref = getReferralById(id);
  if (!ref) return null;
  ref.status = 'declined';
  ref.reviewedBy = String(reviewedBy || 'แพทย์/เจ้าหน้าที่คลินิก (สมมติ)').trim().slice(0, 120);
  ref.reviewNote = String(reviewNote || 'คลินิกแนะนำให้นัดปรึกษาแพทย์ก่อน').trim().slice(0, 300);
  ref.updatedAt = new Date().toISOString();
  return ref;
}

export function markReferralConverted(id, orderId) {
  const ref = getReferralById(id);
  if (!ref) return null;
  ref.status = 'converted_to_order';
  ref.convertedOrderId = orderId;
  ref.updatedAt = new Date().toISOString();
  return ref;
}

export function resetInMemoryReferrals() {
  inMemoryReferrals.length = 0;
  referralSeq = 1;
}
