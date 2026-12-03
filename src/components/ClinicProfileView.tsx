import { List } from 'antd-mobile';
import { Building2, Check, Settings2 } from 'lucide-react';
import type { ClinicStorefront, LiffSession } from '../types';

interface ClinicProfileViewProps {
  clinics: ClinicStorefront[];
  activeClinic: ClinicStorefront;
  liffSession: LiffSession;
  onSelectClinic: (clinic: ClinicStorefront) => void;
  onOpenClinicAdmin: () => void;
}

export function ClinicProfileView({
  clinics,
  activeClinic,
  liffSession,
  onSelectClinic,
  onOpenClinicAdmin,
}: ClinicProfileViewProps) {
  return (
    <div className="page-screen">
      <div className="screen-header">
        <h1 className="screen-title">ข้อมูลคลินิก</h1>
      </div>

      <div className="profile-layout-grid">
        <div className="profile-col-left">
          {/* Quick Entry to Clinic Admin */}
          <section className="flat-section profile-admin-cta-section profile-card-desktop">
        <div className="profile-admin-cta-card">
          <div>
            <div className="profile-admin-cta-title">หลังบ้านร้านคลินิก</div>
            <p className="profile-admin-cta-sub">
              เปลี่ยนชื่อคลินิก อัปโหลดรูปหน้าร้าน/โลโก้ เปิด-ปิดรายการ ตั้งราคาขาย LINE OA และ PromptPay
            </p>
          </div>
          <button
            type="button"
            className="btn-solid-primary btn-full"
            onClick={onOpenClinicAdmin}
          >
            <Settings2 size={16} strokeWidth={2} />
            เปิดระบบหลังบ้านคลินิก
          </button>
        </div>
      </section>

      <div className="section-gap profile-mobile-gap" />

      <section className="flat-section profile-card-desktop">
        <div className="profile-section-head">
          <h2 className="section-heading">สลับร้านคลินิกสมมติสำหรับสาธิต</h2>
          <p className="section-sub">แต่ละคลินิกมีหน้าร้าน โลโก้ ราคาขาย และช่องทางรับเงินแยกกัน</p>
        </div>

        <div className="clinic-radio-list">
          {clinics.map((clinic) => {
            const isSelected = clinic.slug === activeClinic.slug;
            return (
              <button
                key={clinic.slug}
                type="button"
                className={`clinic-radio-row ${isSelected ? 'selected' : ''}`}
                onClick={() => onSelectClinic(clinic)}
              >
                <div className="clinic-radio-avatar">
                  {clinic.logoUrl ? (
                    <img src={clinic.logoUrl} alt={`โลโก้ ${clinic.name}`} />
                  ) : (
                    <Building2 size={18} strokeWidth={1.75} />
                  )}
                </div>
                <div className="clinic-radio-body">
                  <div className="clinic-radio-name">{clinic.name}</div>
                  <div className="clinic-radio-sub">
                    {clinic.clinicType} · /?clinic={clinic.slug}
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
        </div>

        <div className="profile-col-right">
          <div className="section-gap profile-mobile-gap" />

          <section className="flat-section profile-card-desktop">
            <div className="profile-section-head">
              <h2 className="section-heading">การเชื่อมต่อ LINE & หน้าร้านปัจจุบัน</h2>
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
            <List.Item extra={`/?clinic=${activeClinic.slug}`}>เส้นทางหน้าร้าน</List.Item>
            <List.Item extra={activeClinic.lineOaHandle || 'ยังไม่ตั้งค่า'}>LINE OA คลินิก</List.Item>
            <List.Item extra={activeClinic.promptPayEnabled ? activeClinic.promptPayId : 'ปิดอยู่'}>
              PromptPay (สมมติ)
            </List.Item>
            <List.Item extra={activeClinic.linePayEnabled ? 'เปิด (สมมติ)' : 'ปิดอยู่'}>
              LINE Pay Thailand
            </List.Item>
            <List.Item extra={liffSession.mode === 'liff' ? 'LIFF จริง' : 'โหมดจำลองในเครื่อง'}>
              สถานะ LIFF
            </List.Item>
            <List.Item extra={liffSession.displayName}>เจ้าหน้าที่</List.Item>
          </List>
        </div>
        <p className="profile-footnote">
          เตรียมตัวเชื่อม @line/liff ไว้แล้ว เมื่ออนุมัติใช้จริงให้ใส่ VITE_LIFF_ID ในไฟล์ .env
        </p>
      </section>

      <div className="section-gap profile-mobile-gap" />

      <section className="flat-section profile-card-desktop">
        <div className="profile-section-head">
          <h2 className="section-heading">ขอบเขตต้นแบบ</h2>
          <ul className="scope-list">
            <li>รันเฉพาะในเครื่องนี้ (localhost) ไม่ได้นำขึ้นออนไลน์</li>
            <li>ยังไม่เชื่อมต่อบัญชี LINE จริง และไม่มีการตัดเงินจริงผ่าน PromptPay / LINE Pay</li>
            <li>ราคาอ้างอิงใน catalog.json ไม่ถูกแก้ไข ราคาขายคลินิกบันทึกแยกในเครื่อง</li>
            <li>ไม่เก็บข้อมูลคนไข้ ใบยินยอม หรือไฟล์ผลตรวจพันธุกรรม</li>
            <li>ATGG เป็นผู้ขายชุดตรวจ · ATGenes เป็นห้องปฏิบัติการผู้ตรวจและส่งผลตรงถึงแพทย์</li>
          </ul>
        </div>
      </section>
        </div>
      </div>
    </div>
  );
}
