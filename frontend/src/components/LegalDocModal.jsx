// src/components/LegalDocModal.jsx
import { useEffect, useState } from 'react'

const IconShield = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    <path d="M9 12l2 2 4-4" />
  </svg>
)

const IconFileText = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
    <polyline points="14 2 14 8 20 8" />
    <line x1="16" y1="13" x2="8" y2="13" />
    <line x1="16" y1="17" x2="8" y2="17" />
    <polyline points="10 9 9 9 8 9" />
  </svg>
)

const IconHeadphones = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 18v-6a9 9 0 0 1 18 0v6" />
    <path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z" />
  </svg>
)

const IconCheck = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#10b981" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="20 6 9 17 4 12" />
  </svg>
)

export default function LegalDocModal({ docType, onClose }) {
  const [activeTab, setActiveTab] = useState(docType || 'privacy')

  useEffect(() => {
    if (docType) setActiveTab(docType)
  }, [docType])

  useEffect(() => {
    if (docType) {
      document.body.style.overflow = 'hidden'
    } else {
      document.body.style.overflow = ''
    }
    return () => { document.body.style.overflow = '' }
  }, [docType])

  if (!docType) return null

  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 99999,
        backgroundColor: 'rgba(15, 23, 42, 0.75)',
        backdropFilter: 'blur(10px)',
        WebkitBackdropFilter: 'blur(10px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: '1.25rem',
      }}
      onClick={onClose}
    >
      <div
        style={{
          width: '100%', maxWidth: '820px', background: '#ffffff',
          borderRadius: '24px', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.3)',
          overflow: 'hidden', border: '1px solid #e2e8f0',
          animation: 'popupScaleIn 0.25s cubic-bezier(0.16, 1, 0.3, 1)',
          maxHeight: '88vh', display: 'flex', flexDirection: 'column',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Bar */}
        <div style={{
          padding: '20px 24px 16px 24px',
          background: 'linear-gradient(135deg, #064e3b, #047857)',
          color: '#ffffff',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div style={{
              width: 44, height: 44, borderRadius: '14px',
              background: 'rgba(255, 255, 255, 0.15)',
              backdropFilter: 'blur(6px)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
            }}>
              {activeTab === 'privacy' && <IconShield />}
              {activeTab === 'terms' && <IconFileText />}
              {activeTab === 'support' && <IconHeadphones />}
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: 20, fontWeight: 800, color: '#ffffff', letterSpacing: '-0.02em' }}>
                MealMate Legal &amp; Policies
              </h3>
              <div style={{ fontSize: 13, color: '#a7f3d0', fontWeight: 600, marginTop: 2 }}>
                Made with Love, Delivered Fresh · Effective Date: August 1, 2026
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            style={{
              background: 'rgba(255, 255, 255, 0.2)', border: 'none',
              width: 36, height: 36, borderRadius: '50%', cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: '#ffffff', fontSize: 16, transition: 'all 0.15s',
            }}
          >
            ✕
          </button>
        </div>

        {/* Tab Switcher */}
        <div style={{
          display: 'flex', background: '#f8fafc',
          borderBottom: '1px solid #e2e8f0', padding: '6px 16px', gap: 8
        }}>
          <button
            type="button"
            onClick={() => setActiveTab('privacy')}
            style={{
              padding: '10px 18px', borderRadius: 12, border: 'none',
              background: activeTab === 'privacy' ? '#ffffff' : 'transparent',
              color: activeTab === 'privacy' ? '#047857' : '#64748b',
              fontWeight: activeTab === 'privacy' ? 800 : 600, fontSize: 13,
              cursor: 'pointer', boxShadow: activeTab === 'privacy' ? '0 2px 8px rgba(0,0,0,0.06)' : 'none',
              transition: 'all 0.2s', display: 'flex', alignItems: 'center', gap: 6
            }}
          >
            <IconShield /> Privacy Policy
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('terms')}
            style={{
              padding: '10px 18px', borderRadius: 12, border: 'none',
              background: activeTab === 'terms' ? '#ffffff' : 'transparent',
              color: activeTab === 'terms' ? '#047857' : '#64748b',
              fontWeight: activeTab === 'terms' ? 800 : 600, fontSize: 13,
              cursor: 'pointer', boxShadow: activeTab === 'terms' ? '0 2px 8px rgba(0,0,0,0.06)' : 'none',
              transition: 'all 0.2s', display: 'flex', alignItems: 'center', gap: 6
            }}
          >
            <IconFileText /> Terms of Service
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('support')}
            style={{
              padding: '10px 18px', borderRadius: 12, border: 'none',
              background: activeTab === 'support' ? '#ffffff' : 'transparent',
              color: activeTab === 'support' ? '#047857' : '#64748b',
              fontWeight: activeTab === 'support' ? 800 : 600, fontSize: 13,
              cursor: 'pointer', boxShadow: activeTab === 'support' ? '0 2px 8px rgba(0,0,0,0.06)' : 'none',
              transition: 'all 0.2s', display: 'flex', alignItems: 'center', gap: 6
            }}
          >
            <IconHeadphones /> Support &amp; Refunds
          </button>
        </div>

        {/* Scrollable Document Content */}
        <div style={{ padding: '24px 28px', overflowY: 'auto', flex: 1, color: '#334155', lineHeight: 1.65, fontSize: 14 }}>
          
          {/* ──────────────── PRIVACY POLICY CONTENT ──────────────── */}
          {activeTab === 'privacy' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', padding: 16, borderRadius: 16 }}>
                <h4 style={{ margin: '0 0 6px 0', color: '#166534', fontSize: 16, fontWeight: 800 }}>1. Introduction</h4>
                <p style={{ margin: 0, color: '#15803d', fontSize: 13.5 }}>
                  MealMate (&quot;MealMate&quot;, &quot;we&quot;, &quot;our&quot;, or &quot;us&quot;) values your privacy and is committed to protecting your personal information. This Privacy Policy explains how we collect, use, store, and protect your information when you use the MealMate Smart Tiffin Delivery System. By creating an account or using our services, you agree to the practices described in this Privacy Policy.
                </p>
              </div>

              <div>
                <h4 style={{ margin: '0 0 10px 0', color: '#0f172a', fontSize: 15, fontWeight: 800 }}>2. Information We Collect</h4>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <div style={{ background: '#f8fafc', padding: 14, borderRadius: 14, border: '1px solid #e2e8f0' }}>
                    <strong style={{ color: '#047857', fontSize: 13, display: 'block', marginBottom: 6 }}>Personal &amp; Address Data:</strong>
                    <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, color: '#475569' }}>
                      <li>Full Name &amp; Mobile Number</li>
                      <li>Email Address</li>
                      <li>Delivery Area/Group, Room Number, &amp; Landmark</li>
                    </ul>
                  </div>

                  <div style={{ background: '#f8fafc', padding: 14, borderRadius: 14, border: '1px solid #e2e8f0' }}>
                    <strong style={{ color: '#047857', fontSize: 13, display: 'block', marginBottom: 6 }}>Order &amp; Debit Ledger Data:</strong>
                    <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, color: '#475569' }}>
                      <li>Daily meal selections &amp; extra rotis</li>
                      <li>Order status &amp; cancellation history</li>
                      <li>Outstanding balances &amp; settlement history</li>
                    </ul>
                  </div>
                </div>
              </div>

              <div>
                <h4 style={{ margin: '0 0 10px 0', color: '#0f172a', fontSize: 15, fontWeight: 800 }}>3. How We Use Your Information</h4>
                <ul style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 4, color: '#475569' }}>
                  <li>Process and manage daily tiffin meal orders and routing.</li>
                  <li>Deliver meals to your specified room and area location.</li>
                  <li>Maintain your real-time Debit Ledger and track payment settlements.</li>
                  <li>Send SMS notifications (via Fast2SMS) and Email alerts (via Gmail SMTP).</li>
                  <li>Provide customer support via in-app live chat.</li>
                  <li>Detect fraud, enforce security, and prevent unauthorized access.</li>
                </ul>
              </div>

              <div>
                <h4 style={{ margin: '0 0 10px 0', color: '#0f172a', fontSize: 15, fontWeight: 800 }}>4. Authentication &amp; Security</h4>
                <div style={{ background: '#ecfdf5', padding: 14, borderRadius: 14, border: '1px solid #a7f3d0' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, fontSize: 12.5, color: '#065f46' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}><IconCheck /> JWT-based secure authentication</div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}><IconCheck /> Password hashing (bcrypt/PBKDF2)</div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}><IconCheck /> SSL/TLS encrypted communication</div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}><IconCheck /> Super Admin Email OTP (5-min validity)</div>
                  </div>
                </div>
              </div>

              <div>
                <h4 style={{ margin: '0 0 10px 0', color: '#0f172a', fontSize: 15, fontWeight: 800 }}>5. Third-Party Services</h4>
                <p style={{ margin: 0, color: '#475569' }}>
                  MealMate uses trusted third-party providers including <strong>Fast2SMS</strong> for SMS notifications and <strong>Gmail SMTP</strong> for email notifications and Super Admin OTP security. We do <strong>NOT</strong> sell, rent, or trade your personal information to third parties.
                </p>
              </div>

              <div>
                <h4 style={{ margin: '0 0 8px 0', color: '#0f172a', fontSize: 15, fontWeight: 800 }}>6. Your Rights &amp; Data Retention</h4>
                <p style={{ margin: 0, color: '#475569' }}>
                  You have the right to inspect, update, or correct your personal profile and delivery address at any time. Accounts and ledger records are retained to maintain financial history and comply with operational standards.
                </p>
              </div>

              <div style={{ background: '#f8fafc', padding: 16, borderRadius: 16, border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div>
                  <strong style={{ color: '#0f172a', fontSize: 14, display: 'block' }}>Contact Privacy Team</strong>
                  <span style={{ fontSize: 12.5, color: '#64748b' }}>support.mealmate.team@gmail.com · +91 97233 52315</span>
                </div>
                <a href="mailto:support.mealmate.team@gmail.com" style={{ padding: '8px 16px', borderRadius: 10, background: '#047857', color: '#ffffff', fontSize: 12, fontWeight: 700, textDecoration: 'none' }}>
                  Send Email
                </a>
              </div>
            </div>
          )}

          {/* ──────────────── TERMS OF SERVICE CONTENT ──────────────── */}
          {activeTab === 'terms' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', padding: 16, borderRadius: 16 }}>
                <h4 style={{ margin: '0 0 6px 0', color: '#0f172a', fontSize: 16, fontWeight: 800 }}>Welcome to MealMate</h4>
                <p style={{ margin: 0, color: '#475569', fontSize: 13.5 }}>
                  By registering an account or placing an order through the MealMate Smart Tiffin Delivery System, you agree to comply with and be bound by these Terms of Service.
                </p>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                <div style={{ background: '#ffffff', padding: 14, borderRadius: 14, border: '1px solid #cbd5e1' }}>
                  <h5 style={{ margin: '0 0 6px 0', color: '#047857', fontSize: 14, fontWeight: 800 }}>1. User Accounts</h5>
                  <p style={{ margin: 0, fontSize: 12.5, color: '#475569' }}>
                    Users must provide accurate information during registration and keep credentials safe. Customers may place orders, manage profile details, track delivery, and view debit history.
                  </p>
                </div>

                <div style={{ background: '#ffffff', padding: 14, borderRadius: 14, border: '1px solid #cbd5e1' }}>
                  <h5 style={{ margin: '0 0 6px 0', color: '#047857', fontSize: 14, fontWeight: 800 }}>2. Orders &amp; Cancellations</h5>
                  <p style={{ margin: 0, fontSize: 12.5, color: '#475569' }}>
                    Orders are subject to kitchen capacity and menu availability. Cancellations are permitted prior to dispatch. Dispatched orders cannot be cancelled except by special admin review.
                  </p>
                </div>
              </div>

              <div>
                <h4 style={{ margin: '0 0 10px 0', color: '#0f172a', fontSize: 15, fontWeight: 800 }}>3. Debit Ledger &amp; Payment Obligations</h4>
                <div style={{ background: '#fff7ed', padding: 16, borderRadius: 16, border: '1px solid #ffedd5' }}>
                  <p style={{ margin: '0 0 8px 0', color: '#9a3412', fontSize: 13, fontWeight: 700 }}>
                    MealMate maintains an official Debit Ledger recording:
                  </p>
                  <ul style={{ margin: 0, paddingLeft: 20, fontSize: 12.5, color: '#c2410c' }}>
                    <li>Accumulated outstanding tiffin balances</li>
                    <li>Partial payment credits &amp; complete settlements</li>
                    <li>Transaction timestamps and receipt histories</li>
                  </ul>
                  <p style={{ margin: '8px 0 0 0', color: '#9a3412', fontSize: 12, fontWeight: 600 }}>
                    Customers agree to settle outstanding dues within the communicated payment period. Failure to clear dues may temporarily limit ordering privileges.
                  </p>
                </div>
              </div>

              <div>
                <h4 style={{ margin: '0 0 10px 0', color: '#0f172a', fontSize: 15, fontWeight: 800 }}>4. Delivery Responsibilities</h4>
                <p style={{ margin: 0, color: '#475569' }}>
                  Customers are responsible for specifying correct delivery details (Area/Group, Room Number, Landmark, and contact phone). MealMate is not liable for delivery delays resulting from incomplete or inaccurate address information.
                </p>
              </div>

              <div>
                <h4 style={{ margin: '0 0 10px 0', color: '#0f172a', fontSize: 15, fontWeight: 800 }}>5. Intellectual Property &amp; Conduct</h4>
                <p style={{ margin: 0, color: '#475569' }}>
                  All branding, software, logos, and technology belong exclusively to MealMate. Users agree to maintain respectful language in support communications and refrain from misusing platform features.
                </p>
              </div>

              <div>
                <h4 style={{ margin: '0 0 8px 0', color: '#0f172a', fontSize: 15, fontWeight: 800 }}>6. Limitation of Liability</h4>
                <p style={{ margin: 0, color: '#475569' }}>
                  MealMate is not liable for indirect damages arising from network interruptions or force majeure events. Our liability is limited to the value of the affected meal order as mandated by applicable law.
                </p>
              </div>
            </div>
          )}

          {/* ──────────────── SUPPORT & REFUNDS CONTENT ──────────────── */}
          {activeTab === 'support' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', padding: 16, borderRadius: 16 }}>
                <h4 style={{ margin: '0 0 6px 0', color: '#166534', fontSize: 16, fontWeight: 800 }}>Dedicated Customer Support</h4>
                <p style={{ margin: 0, color: '#15803d', fontSize: 13.5 }}>
                  At MealMate, we are committed to serving fresh, high-quality tiffins and ensuring an exceptional experience. If you require assistance with an order, billing, or delivery, our team is ready to help.
                </p>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                <div style={{ background: '#f8fafc', padding: 16, borderRadius: 16, border: '1px solid #e2e8f0' }}>
                  <strong style={{ color: '#047857', fontSize: 14, display: 'block', marginBottom: 8 }}>Support Operating Windows:</strong>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12.5, color: '#334155' }}>
                    <div>🌅 <strong>Lunch Delivery:</strong> 8:00 AM – 3:00 PM</div>
                    <div>🌆 <strong>Dinner Delivery:</strong> 5:00 PM – 10:00 PM</div>
                  </div>
                </div>

                <div style={{ background: '#f8fafc', padding: 16, borderRadius: 16, border: '1px solid #e2e8f0' }}>
                  <strong style={{ color: '#047857', fontSize: 14, display: 'block', marginBottom: 8 }}>Contact Channels:</strong>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12.5, color: '#334155' }}>
                    <div>💬 <strong>In-App Chat:</strong> Real-time tab in Dashboard</div>
                    <div>📧 <strong>Email:</strong> support.mealmate.team@gmail.com</div>
                    <div>📞 <strong>Phone:</strong> +91 97233 52315</div>
                  </div>
                </div>
              </div>

              <div>
                <h4 style={{ margin: '0 0 10px 0', color: '#0f172a', fontSize: 15, fontWeight: 800 }}>Order Concerns &amp; Food Quality Complaints</h4>
                <p style={{ margin: 0, color: '#475569' }}>
                  If you encounter any issues such as missing items, incorrect roti quantities, or food quality concerns, please notify us within <strong>2 hours</strong> of meal delivery via in-app live chat or phone. We will promptly evaluate and dispatch replacements or adjust your ledger.
                </p>
              </div>

              <div>
                <h4 style={{ margin: '0 0 10px 0', color: '#0f172a', fontSize: 15, fontWeight: 800 }}>Debit Ledger Adjustments &amp; Refunds</h4>
                <div style={{ background: '#ffffff', padding: 14, borderRadius: 14, border: '1px solid #cbd5e1' }}>
                  <ul style={{ margin: 0, paddingLeft: 20, fontSize: 13, color: '#334155', display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <li><strong>Pre-Dispatch Cancellations:</strong> Orders cancelled before kitchen dispatch will not be charged to your debit ledger.</li>
                    <li><strong>Order Credits:</strong> If an item cannot be delivered after confirmation, the full meal value is credited to your ledger balance.</li>
                    <li><strong>Payment Proofs:</strong> All settlement entries and partial payments reflect in real-time under Payment History.</li>
                  </ul>
                </div>
              </div>
            </div>
          )}

        </div>

        {/* Modal Footer */}
        <div style={{
          padding: '14px 24px', background: '#f8fafc',
          borderTop: '1px solid #e2e8f0', display: 'flex',
          alignItems: 'center', justifyContent: 'space-between',
        }}>
          <span style={{ fontSize: 12, color: '#64748b', fontWeight: 600 }}>
            © 2026 MealMate Nourishing Moments. All Rights Reserved.
          </span>
          <button
            type="button"
            onClick={onClose}
            style={{
              padding: '8px 20px', borderRadius: 10, border: 'none',
              background: 'linear-gradient(135deg, #10b981, #059669)',
              color: '#ffffff', fontWeight: 700, fontSize: 13, cursor: 'pointer',
              boxShadow: '0 2px 8px rgba(5, 150, 105, 0.25)',
            }}
          >
            Close Window
          </button>
        </div>
      </div>
    </div>
  )
}
