import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  MessageCircle,
  Phone,
  RotateCcw,
  Send,
  ShieldAlert,
  Stethoscope,
} from 'lucide-react';
import type { CatalogDataset, ClinicStorefront } from '../types';
import {
  ADVISOR_RULES,
  createEmptyIntake,
  evaluateAdvisor,
  evaluateRedFlags,
} from '../advisor/engine';
import { answerGeneralFaqOnly } from '../advisor/faq';
import type {
  AdvisorEvaluationResult,
  AdvisorIntakeProfile,
  AdvisorReferralDraft,
  AdvisorStep,
  AgeGroupOption,
  BudgetPreference,
  PregnancyStatus,
  SexOption,
} from '../advisor/types';
import { fetchAdvisorStatus, submitAdvisorReferral } from '../lib/api';
import { formatBaht } from '../lib/format';

interface AdvisorViewProps {
  dataset: CatalogDataset;
  activeClinic: ClinicStorefront;
  onGoToCatalog: () => void;
  onOpenClinicAdminReferrals: () => void;
  onReferralCreated: (referral: AdvisorReferralDraft) => void;
}

const AGE_GROUPS: AgeGroupOption[] = ['18-29', '30-39', '40-49', '50-59', '60+'];

const SEX_OPTIONS: Array<{ id: SexOption; label: string }> = [
  { id: 'female', label: 'หญิง' },
  { id: 'male', label: 'ชาย' },
  { id: 'other', label: 'ไม่ระบุ' },
];

const PREGNANCY_OPTIONS: Array<{ id: PregnancyStatus; label: string }> = [
  { id: 'no', label: 'ไม่ได้ตั้งครรภ์' },
  { id: 'yes_no_symptoms', label: 'ตั้งครรภ์ (ไม่มีอาการผิดปกติ)' },
  { id: 'yes_with_symptoms', label: 'ตั้งครรภ์ และมีเลือดออกหรือปวดท้องมาก' },
  { id: 'unsure', label: 'ไม่แน่ใจ' },
];

const PREFERENCE_OPTIONS: Array<{ id: BudgetPreference; label: string }> = [
  { id: 'economy', label: 'เน้นประหยัด' },
  { id: 'balanced', label: 'สมดุล' },
  { id: 'comprehensive', label: 'ครบถ้วน' },
];

const BUDGET_PRESETS: Array<{ label: string; value: number | null }> = [
  { label: '1,500 บ.', value: 1500 },
  { label: '5,000 บ.', value: 5000 },
  { label: '10,000 บ.', value: 10000 },
  { label: 'ไม่จำกัดงบ', value: null },
];

function toggleArray(list: string[], id: string, exclusiveId?: string): string[] {
  if (exclusiveId && id === exclusiveId) {
    return list.includes(exclusiveId) ? [] : [exclusiveId];
  }
  const filtered = exclusiveId ? list.filter((x) => x !== exclusiveId) : [...list];
  return filtered.includes(id) ? filtered.filter((x) => x !== id) : [...filtered, id];
}

export function AdvisorView({
  dataset,
  activeClinic,
  onGoToCatalog,
  onOpenClinicAdminReferrals,
  onReferralCreated,
}: AdvisorViewProps) {
  const [advisorEnabled, setAdvisorEnabled] = useState(
    (import.meta.env.VITE_ADVISOR_ENABLED as string | undefined) !== 'false'
  );
  const [step, setStep] = useState<AdvisorStep>('consent');
  const [intake, setIntake] = useState<AdvisorIntakeProfile>(createEmptyIntake);
  const [evalResult, setEvalResult] = useState<AdvisorEvaluationResult | null>(null);
  const [submittedReferral, setSubmittedReferral] = useState<AdvisorReferralDraft | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [faqInput, setFaqInput] = useState('');
  const [faqAnswer, setFaqAnswer] = useState<string | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [showStaffContact, setShowStaffContact] = useState(false);

  useEffect(() => {
    let active = true;
    fetchAdvisorStatus().then((st) => {
      if (!active) return;
      setAdvisorEnabled(st.advisorEnabled);
      if (!st.advisorEnabled) {
        setStep('disabled');
      }
    });
    return () => {
      active = false;
    };
  }, []);

  function handleReset() {
    setIntake(createEmptyIntake());
    setEvalResult(null);
    setSubmittedReferral(null);
    setErrorMsg(null);
    setFaqInput('');
    setFaqAnswer(null);
    setCopiedSummary(false);
    setStep(advisorEnabled ? 'consent' : 'disabled');
  }

  function handleHistorySubmit() {
    const nextIntake: AdvisorIntakeProfile = {
      ...intake,
      symptoms: intake.symptoms.length > 0 ? intake.symptoms : ['none'],
      chronicConditions: intake.chronicConditions.length > 0 ? intake.chronicConditions : ['none'],
      medications: intake.medications.length > 0 ? intake.medications : ['none'],
      familyHistory: intake.familyHistory.length > 0 ? intake.familyHistory : ['none'],
    };
    setIntake(nextIntake);

    const rf = evaluateRedFlags(nextIntake, ADVISOR_RULES);
    if (rf?.triggered) {
      const stopResult = evaluateAdvisor(nextIntake, dataset.items, activeClinic, {
        advisorEnabled,
      });
      setEvalResult(stopResult);
      setStep('red_flag_stop');
      window.scrollTo({ top: 0 });
      return;
    }

    setStep('budget');
    window.scrollTo({ top: 0 });
  }

  function handleBudgetSubmit() {
    const result = evaluateAdvisor(intake, dataset.items, activeClinic, { advisorEnabled });
    setEvalResult(result);
    setStep(result.step);
    window.scrollTo({ top: 0 });
  }

  async function handleSubmitReferral() {
    if (!evalResult || evalResult.recommendations.length === 0) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const referral = await submitAdvisorReferral({
        clinicSlug: activeClinic.slug,
        recommendations: evalResult.recommendations,
        budgetNote: evalResult.budgetNote,
        doctorSummary: evalResult.doctorSummary,
      });
      setSubmittedReferral(referral);
      onReferralCreated(referral);
      setStep('submitted');
      window.scrollTo({ top: 0 });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ส่งใบแนะนำให้คลินิกไม่สำเร็จ');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCopySummary() {
    const text = submittedReferral?.doctorSummary || evalResult?.doctorSummary;
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSummary(true);
      window.setTimeout(() => setCopiedSummary(false), 1800);
    } catch {
      setCopiedSummary(false);
    }
  }

  const stepIndex =
    step === 'profile'
      ? 1
      : step === 'history'
        ? 2
        : step === 'budget'
          ? 3
          : step === 'result' || step === 'submitted'
            ? 4
            : 0;

  return (
    <div className="page-screen advisor-screen">
      {/* Flat header with persistent คุยกับเจ้าหน้าที่ button on EVERY screen */}
      <div className="advisor-topbar">
        <div className="advisor-topbar-text">
          <h1 className="advisor-topbar-title">ช่วยเลือกชุดตรวจ</h1>
          <p className="advisor-topbar-sub">
            {activeClinic.name} · ตารางกฎ ({ADVISOR_RULES.medicalReviewStatus})
          </p>
        </div>
        <button
          type="button"
          className="advisor-staff-btn"
          onClick={() => setShowStaffContact((v) => !v)}
          data-testid="advisor-staff-btn"
        >
          <MessageCircle size={14} />
          <span>คุยกับเจ้าหน้าที่</span>
        </button>
      </div>

      <div className="advisor-meta-strip">
        <span>ใช้ตารางกฎเท่านั้น · ไม่ส่งข้อมูลสุขภาพให้ AI</span>
        <span>ไม่บันทึกลงดิสก์</span>
      </div>

      {showStaffContact && (
        <div className="advisor-staff-drawer" role="region" aria-label="ช่องทางติดต่อเจ้าหน้าที่">
          <div className="advisor-staff-drawer-row">
            <strong>{activeClinic.name}</strong>
            <span>LINE OA: {activeClinic.lineOaHandle || '@demo-clinic'}</span>
            <span>โทร (สมมติ): {activeClinic.contactPhone}</span>
          </div>
          <p className="advisor-staff-note">
            โหมดต้นแบบในเครื่อง — ยังไม่เปิดแชทหรือส่งข้อความออกบัญชี LINE จริง
          </p>
        </div>
      )}

      <div className="advisor-body">
        {stepIndex > 0 && (
          <div className="advisor-progress">
            <div className="advisor-step-bar">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className={`advisor-step-seg ${stepIndex >= n ? 'active' : ''}`}
                />
              ))}
            </div>
            <p className="advisor-step-caption">
              {step === 'profile' && 'ขั้นตอนที่ 1 จาก 3 · ข้อมูลพื้นฐานและเป้าหมาย'}
              {step === 'history' && 'ขั้นตอนที่ 2 จาก 3 · คัดกรองสัญญาณอันตรายและประวัติ'}
              {step === 'budget' && 'ขั้นตอนที่ 3 จาก 3 · งบประมาณและรูปแบบชุดตรวจ'}
              {step === 'result' && 'ใบแนะนำชุดตรวจเบื้องต้น (รอคลินิกพิจารณา)'}
              {step === 'submitted' && 'ส่งใบแนะนำเข้าหลังบ้านคลินิกแล้ว'}
            </p>
          </div>
        )}

        {errorMsg && <div className="inline-error">{errorMsg}</div>}

        {/* DISABLED (KILL SWITCH) */}
        {step === 'disabled' && (
          <section className="advisor-section" data-testid="advisor-disabled">
            <div className="advisor-warn-box">
              ระบบช่วยเลือกชุดตรวจปิดใช้งานชั่วคราว กรุณาเลือกดูรายการตรวจในหน้าร้านหรือคุยกับเจ้าหน้าที่คลินิกแทนครับ
            </div>
            <button type="button" className="btn-solid-primary btn-full" onClick={onGoToCatalog}>
              กลับไปดูรายการตรวจหน้าร้าน
            </button>
          </section>
        )}

        {/* STEP 0: CONSENT + 18+ */}
        {step === 'consent' && (
          <section className="advisor-section" data-testid="advisor-step-consent">
            <h2 className="advisor-heading">ข้อตกลงและความยินยอมก่อนเริ่มต้น</h2>
            <div className="advisor-disclaimer-box" data-testid="advisor-disclaimer">
              {ADVISOR_RULES.preStartDisclaimer}
            </div>

            <p className="advisor-hint">
              ระบบไม่ขอชื่อ-นามสกุล เลขบัตรประชาชน หรือเบอร์โทรศัพท์ และไม่บันทึกคำตอบด้านสุขภาพลงดิสก์ ผลลัพธ์จะเป็นใบแนะนำเพื่อส่งให้แพทย์หรือเจ้าหน้าที่คลินิกพิจารณาก่อนทุกครั้ง
            </p>

            <label className="advisor-check-row">
              <input
                type="checkbox"
                checked={intake.age18Confirmed}
                onChange={(e) =>
                  setIntake((prev) => ({ ...prev, age18Confirmed: e.target.checked }))
                }
                data-testid="advisor-check-age18"
              />
              <span>ข้าพเจ้ายืนยันว่ามีอายุ 18 ปีบริบูรณ์ขึ้นไป</span>
            </label>

            <label className="advisor-check-row">
              <input
                type="checkbox"
                checked={intake.consented}
                onChange={(e) => setIntake((prev) => ({ ...prev, consented: e.target.checked }))}
                data-testid="advisor-check-consent"
              />
              <span>
                ข้าพเจ้ารับทราบข้อจำกัดข้างต้น และยินยอมให้ใช้คำตอบเบื้องต้นจับคู่จากตารางกฎในรอบการใช้งานนี้เท่านั้น
              </span>
            </label>

            <div className="advisor-btn-stack">
              <button
                type="button"
                className="btn-solid-primary btn-full"
                disabled={!intake.age18Confirmed || !intake.consented}
                onClick={() => {
                  setStep('profile');
                  window.scrollTo({ top: 0 });
                }}
                data-testid="advisor-btn-start"
              >
                เริ่มประเมินเบื้องต้น
              </button>
              <button
                type="button"
                className="btn-outline-full"
                onClick={() => setStep('declined')}
                data-testid="advisor-btn-decline"
              >
                ไม่ยินยอม · ดูรายการตรวจหน้าร้านหรือคุยกับเจ้าหน้าที่
              </button>
            </div>
          </section>
        )}

        {/* DECLINED */}
        {step === 'declined' && (
          <section className="advisor-section" data-testid="advisor-step-declined">
            <h2 className="advisor-heading">เลือกดูรายการตรวจด้วยตนเอง</h2>
            <div className="advisor-disclaimer-box">
              สามารถเปิดดูแค็ตตาล็อกรายการตรวจในหน้าร้านคลินิก หรือกด "คุยกับเจ้าหน้าที่" ด้านบนได้ทันทีโดยไม่ต้องตอบแบบสอบถาม
            </div>
            <div className="advisor-btn-stack">
              <button type="button" className="btn-solid-primary btn-full" onClick={onGoToCatalog}>
                ดูรายการตรวจทั้งหมด ({dataset.items.length} รายการ)
              </button>
              <button type="button" className="btn-outline-full" onClick={handleReset}>
                กลับหน้าความยินยอม
              </button>
            </div>
          </section>
        )}

        {/* STEP 1: PROFILE */}
        {step === 'profile' && (
          <section className="advisor-section" data-testid="advisor-step-profile">
            <div className="advisor-field">
              <h2 className="advisor-heading">1. เพศ</h2>
              <div className="advisor-chip-grid">
                {SEX_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`advisor-chip ${intake.sex === opt.id ? 'selected' : ''}`}
                    onClick={() => setIntake((prev) => ({ ...prev, sex: opt.id }))}
                    data-testid={`advisor-sex-${opt.id}`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <hr className="advisor-divider" />

            <div className="advisor-field">
              <h2 className="advisor-heading">2. ช่วงอายุ (18 ปีขึ้นไป)</h2>
              <div className="advisor-chip-grid">
                {AGE_GROUPS.map((ag) => (
                  <button
                    key={ag}
                    type="button"
                    className={`advisor-chip ${intake.ageGroup === ag ? 'selected' : ''}`}
                    onClick={() => setIntake((prev) => ({ ...prev, ageGroup: ag }))}
                    data-testid={`advisor-age-${ag}`}
                  >
                    {ag} ปี
                  </button>
                ))}
              </div>
            </div>

            <hr className="advisor-divider" />

            <div className="advisor-field">
              <h2 className="advisor-heading">3. เป้าหมายที่สนใจตรวจ (เลือกได้มากกว่า 1 ข้อ)</h2>
              <div className="advisor-chip-grid">
                {ADVISOR_RULES.goals.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    className={`advisor-chip ${intake.goals.includes(g.id) ? 'selected' : ''}`}
                    onClick={() =>
                      setIntake((prev) => ({ ...prev, goals: toggleArray(prev.goals, g.id) }))
                    }
                    data-testid={`advisor-goal-${g.id}`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              className="btn-solid-primary btn-full"
              disabled={!intake.sex || !intake.ageGroup || intake.goals.length === 0}
              onClick={() => {
                setStep('history');
                window.scrollTo({ top: 0 });
              }}
              data-testid="advisor-btn-profile-next"
            >
              ถัดไป · คัดกรองสัญญาณอันตราย
            </button>
          </section>
        )}

        {/* STEP 2: HISTORY (RED FLAGS FIRST) */}
        {step === 'history' && (
          <section className="advisor-section" data-testid="advisor-step-history">
            <div className="advisor-redflag-box">
              <h2 className="advisor-redflag-title">
                <ShieldAlert size={17} />
                <span>ตรวจสอบสัญญาณอันตรายก่อน (สำคัญ)</span>
              </h2>
              <p className="advisor-hint">
                หากมีอาการข้อใดต่อไปนี้ ให้เลือกเพื่อดูคำแนะนำฉุกเฉินทันที (หากไม่มี ให้ข้ามไปด้านล่าง)
              </p>
              <div className="advisor-btn-stack">
                {ADVISOR_RULES.redFlags.map((rf) => (
                  <button
                    key={rf.id}
                    type="button"
                    className={`advisor-chip advisor-danger-chip ${
                      intake.redFlagsSelected.includes(rf.id) ? 'selected' : ''
                    }`}
                    onClick={() =>
                      setIntake((prev) => ({
                        ...prev,
                        redFlagsSelected: toggleArray(prev.redFlagsSelected, rf.id),
                      }))
                    }
                    data-testid={`advisor-rf-${rf.id}`}
                  >
                    {rf.label}
                  </button>
                ))}
              </div>
              {intake.redFlagsSelected.length > 0 && (
                <button
                  type="button"
                  className="advisor-danger-btn"
                  onClick={handleHistorySubmit}
                  data-testid="advisor-btn-trigger-rf"
                >
                  แจ้งอาการอันตรายทันที
                </button>
              )}
            </div>

            <div className="advisor-field">
              <h2 className="advisor-heading">อาการทั่วไป (ถ้ามี)</h2>
              <div className="advisor-chip-grid">
                {ADVISOR_RULES.commonSymptoms.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    className={`advisor-chip ${intake.symptoms.includes(s.id) ? 'selected' : ''}`}
                    onClick={() =>
                      setIntake((prev) => ({
                        ...prev,
                        symptoms: toggleArray(prev.symptoms, s.id, 'none'),
                      }))
                    }
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            <hr className="advisor-divider" />

            <div className="advisor-field">
              <h2 className="advisor-heading">โรคประจำตัว</h2>
              <div className="advisor-chip-grid">
                {ADVISOR_RULES.chronicConditionOptions.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className={`advisor-chip ${
                      intake.chronicConditions.includes(c.id) ? 'selected' : ''
                    }`}
                    onClick={() =>
                      setIntake((prev) => ({
                        ...prev,
                        chronicConditions: toggleArray(prev.chronicConditions, c.id, 'none'),
                      }))
                    }
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>

            <hr className="advisor-divider" />

            <div className="advisor-field">
              <h2 className="advisor-heading">ประวัติสุขภาพครอบครัว</h2>
              <div className="advisor-chip-grid">
                {ADVISOR_RULES.familyHistoryOptions.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    className={`advisor-chip ${
                      intake.familyHistory.includes(f.id) ? 'selected' : ''
                    }`}
                    onClick={() =>
                      setIntake((prev) => ({
                        ...prev,
                        familyHistory: toggleArray(prev.familyHistory, f.id, 'none'),
                      }))
                    }
                    data-testid={`advisor-fh-${f.id}`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <hr className="advisor-divider" />

            <div className="advisor-field">
              <h2 className="advisor-heading">สถานะการตั้งครรภ์</h2>
              <div className="advisor-chip-grid">
                {PREGNANCY_OPTIONS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className={`advisor-chip ${intake.pregnancy === p.id ? 'selected' : ''}`}
                    onClick={() => setIntake((prev) => ({ ...prev, pregnancy: p.id }))}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              className="btn-solid-primary btn-full"
              onClick={handleHistorySubmit}
              data-testid="advisor-btn-history-next"
            >
              ถัดไป · กำหนดงบประมาณ
            </button>
          </section>
        )}

        {/* STEP 3: BUDGET */}
        {step === 'budget' && (
          <section className="advisor-section" data-testid="advisor-step-budget">
            <div className="advisor-field">
              <h2 className="advisor-heading">งบประมาณเบื้องต้น</h2>
              <div className="advisor-budget-val tnum">
                {intake.budgetBaht === null
                  ? 'ไม่จำกัดงบประมาณ'
                  : `ไม่เกิน ${intake.budgetBaht.toLocaleString('th-TH')} บาท`}
              </div>
              <input
                type="range"
                className="advisor-slider"
                min={500}
                max={40000}
                step={500}
                value={intake.budgetBaht ?? 15000}
                onChange={(e) =>
                  setIntake((prev) => ({ ...prev, budgetBaht: Number(e.target.value) }))
                }
                aria-label="งบประมาณ"
              />
              <div className="advisor-chip-grid">
                {BUDGET_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    className={`advisor-chip ${intake.budgetBaht === p.value ? 'selected' : ''}`}
                    onClick={() => setIntake((prev) => ({ ...prev, budgetBaht: p.value }))}
                    data-testid={`advisor-budget-${p.value ?? 'unlimited'}`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <hr className="advisor-divider" />

            <div className="advisor-field">
              <h2 className="advisor-heading">รูปแบบที่ต้องการ</h2>
              <div className="advisor-chip-grid">
                {PREFERENCE_OPTIONS.map((pref) => (
                  <button
                    key={pref.id}
                    type="button"
                    className={`advisor-chip ${intake.preference === pref.id ? 'selected' : ''}`}
                    onClick={() => setIntake((prev) => ({ ...prev, preference: pref.id }))}
                  >
                    {pref.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              className="btn-solid-primary btn-full"
              onClick={handleBudgetSubmit}
              data-testid="advisor-btn-evaluate"
            >
              สร้างใบแนะนำชุดตรวจ
            </button>
          </section>
        )}

        {/* STEP 4: RESULT — REFERRAL SHEET ONLY (NO DIRECT BUY / PAY BUTTON!) */}
        {step === 'result' && evalResult && (
          <section className="advisor-section" data-testid="advisor-step-result">
            <div className="advisor-draft-notice">
              <ClipboardCheck size={17} />
              <span>
                <strong>ใบแนะนำเบื้องต้น ({evalResult.medicalReviewStatus})</strong> — ไม่สามารถสั่งซื้อหรือชำระเงินตรงจากหน้านี้ได้ กรุณาส่งให้แพทย์หรือเจ้าหน้าที่คลินิกพิจารณาก่อน
              </span>
            </div>

            {evalResult.budgetNote && (
              <div className="advisor-warn-box" data-testid="advisor-budget-note">
                {evalResult.budgetNote}
              </div>
            )}

            <div className="advisor-rec-list" data-testid="advisor-rec-list">
              {evalResult.recommendations.map((rec) => (
                <article
                  className="advisor-rec-row"
                  key={rec.code}
                  data-testid={`advisor-rec-${rec.code}`}
                >
                  <div className="advisor-rec-top">
                    <div>
                      <h3 className="advisor-rec-name">{rec.nameTh}</h3>
                      <div className="advisor-rec-code">
                        รหัส {rec.code} · {rec.category}
                      </div>
                    </div>
                    <span
                      className={`advisor-single-badge ${rec.priceHold ? 'badge-hold' : ''}`}
                      data-testid={`advisor-badge-${rec.code}`}
                    >
                      {rec.tierLabel}
                    </span>
                  </div>

                  <p className="advisor-rec-reason">{rec.reason}</p>

                  {rec.requiresDoctorConsultOnly ? (
                    /* Requirement 4: Consult-only shows doctor appointment advice ONLY — NO price, NO add button */
                    <div
                      className="advisor-consult-box"
                      data-testid={`advisor-consult-only-${rec.code}`}
                    >
                      <Stethoscope size={15} />
                      <span>
                        แนะนำให้นัดปรึกษาแพทย์ก่อน (ไม่แสดงราคาและไม่เปิดสั่งซื้อตรงในขั้นนี้)
                      </span>
                    </div>
                  ) : (
                    <div className="advisor-rec-bottom">
                      <div>
                        {rec.displayPrice !== null && (
                          <div className="advisor-rec-price tnum">
                            {formatBaht(rec.displayPrice)}
                          </div>
                        )}
                        {rec.overBudgetBy > 0 && (
                          <div className="advisor-rec-over tnum">
                            เกินงบ {rec.overBudgetBy.toLocaleString('th-TH')} บาท
                          </div>
                        )}
                      </div>
                      <span className="advisor-rec-wait">รอคลินิกยืนยัน</span>
                    </div>
                  )}
                </article>
              ))}
            </div>

            <div className="advisor-btn-stack">
              <button
                type="button"
                className="btn-solid-primary btn-full"
                disabled={submitting || evalResult.recommendations.length === 0}
                onClick={handleSubmitReferral}
                data-testid="advisor-btn-send-clinic"
              >
                <Send size={15} />
                <span>{submitting ? 'กำลังส่งใบแนะนำ...' : 'ส่งให้คลินิกพิจารณา'}</span>
              </button>
              <button type="button" className="btn-outline-full" onClick={handleReset}>
                <RotateCcw size={14} />
                <span>ล้างข้อมูลและประเมินใหม่</span>
              </button>
            </div>

            {/* Non-medical general FAQ only */}
            <div className="advisor-faq-box">
              <h3 className="advisor-heading">ถามข้อมูลทั่วไป (ไม่ใช่คำแนะนำทางการแพทย์)</h3>
              <div className="advisor-chip-grid">
                <button
                  type="button"
                  className="advisor-chip"
                  onClick={() =>
                    setFaqAnswer(answerGeneralFaqOnly('เก็บตัวอย่างที่ไหน?', ADVISOR_RULES))
                  }
                >
                  เก็บตัวอย่างที่ไหน?
                </button>
                <button
                  type="button"
                  className="advisor-chip"
                  onClick={() =>
                    setFaqAnswer(answerGeneralFaqOnly('รอผลกี่วัน?', ADVISOR_RULES))
                  }
                >
                  รอผลกี่วัน?
                </button>
              </div>
              <form
                className="advisor-faq-row"
                onSubmit={(e) => {
                  e.preventDefault();
                  setFaqAnswer(answerGeneralFaqOnly(faqInput, ADVISOR_RULES));
                  setFaqInput('');
                }}
              >
                <input
                  type="text"
                  value={faqInput}
                  onChange={(e) => setFaqInput(e.target.value)}
                  placeholder="ถามเรื่องสถานที่เก็บตัวอย่างหรือระยะเวลารอผล"
                />
                <button type="submit" className="advisor-faq-send">
                  ถาม
                </button>
              </form>
              {faqAnswer && <p className="advisor-faq-ans">{faqAnswer}</p>}
            </div>
          </section>
        )}

        {/* SUBMITTED REFERRAL CONFIRMATION */}
        {step === 'submitted' && submittedReferral && (
          <section className="advisor-section" data-testid="advisor-step-submitted">
            <div className="advisor-submitted-box">
              <CheckCircle2 size={34} color="#0f766e" />
              <h2 className="advisor-heading">ส่งใบแนะนำให้คลินิกเรียบร้อยแล้ว</h2>
              <div className="advisor-ref-id tnum" data-testid="advisor-referral-id">
                {submittedReferral.id}
              </div>
              <p className="advisor-hint">
                สถานะ: <strong>รอแพทย์/เจ้าหน้าที่คลินิกพิจารณา</strong> · ใบแนะนำเก็บในหน่วยความจำชั่วคราว (ต้นแบบสมมติ ไม่เขียนข้อมูลสุขภาพลงดิสก์)
              </p>
            </div>

            <div className="advisor-summary-box">
              <div className="advisor-rec-top">
                <h3 className="advisor-heading">สรุปใบแนะนำสำหรับนำไปพบแพทย์</h3>
                <button
                  type="button"
                  className="advisor-chip"
                  style={{ minHeight: 30, padding: '4px 10px', fontSize: 12 }}
                  onClick={handleCopySummary}
                >
                  <Copy size={12} style={{ marginRight: 4, verticalAlign: 'middle' }} />
                  {copiedSummary ? 'คัดลอกแล้ว' : 'คัดลอก'}
                </button>
              </div>
              <pre className="advisor-summary-pre">{submittedReferral.doctorSummary}</pre>
            </div>

            <div className="advisor-btn-stack">
              <button
                type="button"
                className="btn-solid-primary btn-full"
                onClick={onOpenClinicAdminReferrals}
                data-testid="advisor-btn-open-clinic-admin"
              >
                ไปที่หลังบ้านคลินิกเพื่อดูและยืนยันใบแนะนำ (สาธิต)
              </button>
              <button type="button" className="btn-outline-full" onClick={handleReset}>
                ล้างข้อมูลและประเมินใหม่
              </button>
            </div>
          </section>
        )}

        {/* RED FLAG EMERGENCY STOP */}
        {step === 'red_flag_stop' && evalResult?.redFlagAlert && (
          <section className="advisor-section" data-testid="advisor-step-redflag">
            <div className="advisor-emergency-box">
              <h2 className="advisor-redflag-title">
                <AlertTriangle size={19} />
                <span>หยุดการเลือกชุดตรวจชั่วคราว</span>
              </h2>
              {evalResult.redFlagAlert.messages.map((msg, i) => (
                <p className="advisor-emergency-msg" key={i} data-testid={`advisor-emg-${i}`}>
                  {msg}
                </p>
              ))}
              <div className="advisor-btn-stack">
                <a className="advisor-danger-btn" href="tel:1669">
                  <Phone size={16} />
                  <span>โทร 1669 (การแพทย์ฉุกเฉิน)</span>
                </a>
                {(evalResult.redFlagAlert.category === 'self_harm' ||
                  evalResult.redFlagAlert.category === 'both') && (
                  <a className="advisor-danger-btn" href="tel:1323">
                    <Phone size={16} />
                    <span>โทร 1323 (สายด่วนสุขภาพจิต)</span>
                  </a>
                )}
              </div>
            </div>

            <button type="button" className="btn-outline-full" onClick={handleReset}>
              <RotateCcw size={14} />
              <span>ล้างข้อมูลและเริ่มใหม่</span>
            </button>
          </section>
        )}
      </div>
    </div>
  );
}
