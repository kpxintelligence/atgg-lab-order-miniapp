import { List } from 'antd-mobile';
import { Check } from 'lucide-react';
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
    <div className="page-screen">
      <div className="screen-header">
        <h1 className="screen-title">ข้อมูลคลินิก</h1>
      </div>

      <section className="flat-section">
        <div className="profile-section-head">
          <h2 className="section-heading">สลับคลินิกสมมติสำหรับสาธิต</h2>
          <p className="section-sub">เลือกคลินิกเพื่อจำลองมุมมองเจ้าหน้าที่ผู้สั่งตรวจ</p>
        </div>

        <div className="clinic-radio-list">
          {MOCK_CLINICS.map((clinic) => {
            const isSelected = clinic.clinicId === activeClinic.clinicId;
            return (
              <button
                key={clinic.clinicId}
                type="button"
                className={`clinic-radio-row ${isSelected ? 'selected' : ''}`}
                onClick={() => onSelectClinic(clinic)}
              >
                <div className="clinic-radio-body">
                  <div className="clinic-radio-name">{clinic.clinicName}</div>
                  <div className="clinic-radio-sub">
                    {clinic.clinicType} · {clinic.staffName}
                  </div>
                  <div className="clinic-radio-addr">{clinic.deliveryAddress}</div>
                </div>
                <div className="clinic-radio-check">
                  {isSelected && <Check size={18} strokeWidth={2} />}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <div className="section-gap" />

      <section className="flat-section">
        <div className="profile-section-head">
          <h2 className="section-heading">การเชื่อมต่อ LINE (LIFF)</h2>
        </div>
        <div className="profile-liff-list">
          <List
            style={{
              '--font-size': '13px',
              '--border-top': '1px solid #eceef0',
              '--border-bottom': '1px solid #eceef0',
              '--border-inner': '1px solid #eceef0',
            }}
          >
            <List.Item extra={liffSession.mode === 'liff' ? 'LIFF จริง' : 'โหมดจำลองในเครื่อง'}>
              สถานะเชื่อมต่อ
            </List.Item>
            <List.Item extra={liffSession.displayName}>เจ้าหน้าที่</List.Item>
            <List.Item extra={liffSession.userId}>LINE User ID</List.Item>
            <List.Item extra={liffSession.liffId || 'ยังไม่ได้ตั้งค่า'}>LIFF ID</List.Item>
          </List>
        </div>
        <p className="profile-footnote">
          เตรียมตัวเชื่อม @line/liff ไว้แล้ว เมื่ออนุมัติใช้จริงให้ใส่ VITE_LIFF_ID ในไฟล์ .env
        </p>
      </section>

      <div className="section-gap" />

      <section className="flat-section">
        <div className="profile-section-head">
          <h2 className="section-heading">ขอบเขตต้นแบบ</h2>
          <ul className="scope-list">
            <li>รันเฉพาะในเครื่องนี้ (localhost) ไม่ได้นำขึ้นออนไลน์</li>
            <li>ยังไม่เชื่อมต่อบัญชี LINE จริง และยังไม่มีการชำระเงิน</li>
            <li>ไม่เก็บข้อมูลคนไข้ ใบยินยอม หรือไฟล์ผลตรวจพันธุกรรม</li>
            <li>ATGG เป็นผู้ขายชุดตรวจ · ATGenes เป็นห้องปฏิบัติการผู้ตรวจและส่งผลตรงถึงแพทย์</li>
          </ul>
        </div>
      </section>
    </div>
  );
}
