import { Building2, Check, Smartphone, ShieldCheck, Link2 } from 'lucide-react';
import type { LiffSession, MockClinicProfile } from '../types';
import { MOCK_CLINICS } from '../data/mockClinics';

interface ClinicProfileViewProps {
  activeClinic: MockClinicProfile;
  liffSession: LiffSession;
  onSelectClinic: (clinic: MockClinicProfile) => void;
}

export function ClinicProfileView({
  activeClinic,
  liffSession,
  onSelectClinic,
}: ClinicProfileViewProps) {
  return (
    <div className="view-stack">
      <section className="panel-card">
        <div className="panel-head">
          <h3>
            <Smartphone size={17} /> สถานะการเชื่อมต่อ LINE (LIFF)
          </h3>
          <span className={liffSession.mode === 'liff' ? 'badge-line' : 'badge-warn-pill'}>
            {liffSession.mode === 'liff' ? 'LIFF จริง' : 'โหมดจำลองในเครื่อง'}
          </span>
        </div>

        <div className="kv-list">
          <div className="kv-row">
            <span>ผู้ใช้ปัจจุบัน</span>
            <strong>{liffSession.displayName}</strong>
          </div>
          <div className="kv-row">
            <span>LINE User ID</span>
            <code>{liffSession.userId}</code>
          </div>
          <div className="kv-row">
            <span>สภาพแวดล้อม (OS)</span>
            <span>
              {liffSession.os} · {liffSession.isInClient ? 'เปิดในแอป LINE' : 'External Browser'}
            </span>
          </div>
          <div className="kv-row">
            <span>LIFF ID</span>
            <code>{liffSession.liffId || 'ยังไม่ได้ตั้งค่า (VITE_LIFF_ID)'}</code>
          </div>
        </div>
        <p className="muted-small">
          โครงสร้างเตรียมตัวเชื่อม <code>@line/liff</code> ไว้แล้ว เมื่ออนุมัติใช้จริงให้สร้าง LINE
          MINI App Channel ใต้ Provider เดียวกับ LINE OA แล้วใส่ <code>VITE_LIFF_ID</code> ในไฟล์{' '}
          <code>.env</code>
        </p>
      </section>

      <section className="panel-card">
        <div className="panel-head">
          <h3>
            <Building2 size={17} /> สลับคลินิกสมมติสำหรับสาธิต
          </h3>
        </div>
        <p className="muted-small">
          ใช้ทดสอบมุมมองเจ้าหน้าที่คลินิกแต่ละประเภท (ข้อมูลทั้งหมดเป็นข้อมูลสมมติ)
        </p>

        <div className="clinic-switcher-list">
          {MOCK_CLINICS.map((clinic) => {
            const isSelected = clinic.clinicId === activeClinic.clinicId;
            return (
              <button
                key={clinic.clinicId}
                type="button"
                className={`clinic-option ${isSelected ? 'selected' : ''}`}
                onClick={() => onSelectClinic(clinic)}
              >
                <div className="clinic-option-top">
                  <strong>{clinic.clinicName}</strong>
                  {isSelected && (
                    <span className="selected-mark">
                      <Check size={14} /> ใช้งานอยู่
                    </span>
                  )}
                </div>
                <div className="clinic-option-sub">
                  ประเภท: {clinic.clinicType} · ผู้สั่ง: {clinic.staffName}
                </div>
                <div className="clinic-option-addr">{clinic.deliveryAddress}</div>
              </button>
            );
          })}
        </div>
      </section>

      <section className="panel-card">
        <div className="panel-head">
          <h3>
            <ShieldCheck size={17} /> ขอบเขตความปลอดภัยของต้นแบบ
          </h3>
        </div>
        <ul className="plain-list">
          <li>
            <Link2 size={14} /> รันเฉพาะบนเครื่องนี้ (localhost) ไม่ได้นำขึ้นออนไลน์
          </li>
          <li>
            <Link2 size={14} /> ยังไม่เชื่อมต่อบัญชี LINE จริง และยังไม่มีระบบชำระเงิน
          </li>
          <li>
            <Link2 size={14} /> ไม่เก็บข้อมูลคนไข้ ใบยินยอม หรือไฟล์ผลตรวจพันธุกรรม
          </li>
          <li>
            <Link2 size={14} /> ATGG เป็นผู้ขายชุดตรวจ · ATGenes เป็นห้องปฏิบัติการผู้ตรวจและส่งผลตรงถึงแพทย์
          </li>
        </ul>
      </section>
    </div>
  );
}
