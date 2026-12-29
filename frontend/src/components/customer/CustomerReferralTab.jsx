// src/components/customer/CustomerReferralTab.jsx
import { useState } from 'react'

export default function CustomerReferralTab({ profile }) {
  const [copiedCode, setCopiedCode] = useState(false)
  const [copiedLink, setCopiedLink] = useState(false)

  const rawCode = profile?.referral_code
  const isCodeValid = Boolean(rawCode && rawCode !== 'MM------')
  const refCode = isCodeValid ? rawCode : 'Generating...'
  const refLink = isCodeValid ? `${window.location.origin}/register?ref=${refCode}` : 'Generating link...'

  const shareText = `Hey! Join me on MealMate Tiffin Service! Use my referral code *${refCode}* or sign up here: ${refLink} to get 50% OFF on your first meal order! 🍱✨`
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`

  const handleCopyCode = () => {
    if (isCodeValid) {
      navigator.clipboard.writeText(refCode)
      setCopiedCode(true)
      setTimeout(() => setCopiedCode(false), 2200)
    }
  }

  const handleCopyLink = () => {
    if (isCodeValid) {
      navigator.clipboard.writeText(refLink)
      setCopiedLink(true)
      setTimeout(() => setCopiedLink(false), 2200)
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24, maxWidth: 960, margin: '0 auto', fontFamily: 'Inter, system-ui, sans-serif' }}>
      
      {/* ── Top Hero Card ─────────────────────────────────────────────────── */}
      <div style={{
        background: 'linear-gradient(135deg, #9a3412 0%, #c2410c 45%, #ea580c 100%)',
        borderRadius: 24,
        padding: '36px 32px',
        color: '#ffffff',
        boxShadow: '0 16px 36px -10px rgba(194, 65, 12, 0.45)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 24,
        position: 'relative',
        overflow: 'hidden',
        border: '1px solid rgba(255, 255, 255, 0.2)'
      }}>
        {/* Subtle background ambient glows */}
        <div style={{
          position: 'absolute',
          top: '-40%',
          right: '-10%',
          width: 320,
          height: 320,
          background: 'radial-gradient(circle, rgba(253, 224, 71, 0.35) 0%, rgba(253, 224, 71, 0) 70%)',
          pointerEvents: 'none',
          borderRadius: '50%'
        }} />
        <div style={{
          position: 'absolute',
          bottom: '-50%',
          left: '20%',
          width: 280,
          height: 280,
          background: 'radial-gradient(circle, rgba(255, 255, 255, 0.2) 0%, rgba(255, 255, 255, 0) 70%)',
          pointerEvents: 'none',
          borderRadius: '50%'
        }} />

        <div style={{ zIndex: 2, maxWidth: 560 }}>
          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            background: 'rgba(255, 255, 255, 0.18)',
            border: '1px solid rgba(255, 255, 255, 0.3)',
            backdropFilter: 'blur(12px)',
            padding: '6px 14px',
            borderRadius: 30,
            fontSize: 12,
            fontWeight: 700,
            marginBottom: 16,
            letterSpacing: 0.8,
            color: '#fde047',
            textTransform: 'uppercase'
          }}>
            <span className="msym" style={{ fontSize: 16, color: '#fde047' }}>stars</span>
            EXCLUSIVE REFERRAL PROGRAM
          </div>

          <h2 style={{ margin: '0 0 12px 0', fontSize: 32, fontWeight: 800, lineHeight: 1.25, letterSpacing: '-0.02em' }}>
            Refer Friends & Earn <span style={{ color: '#fde047', textShadow: '0 2px 10px rgba(0,0,0,0.15)' }}>50% OFF</span> Credits!
          </h2>

          <p style={{ margin: 0, fontSize: 15, opacity: 0.95, lineHeight: 1.65, color: '#f8fafc' }}>
            Share your unique referral code with friends. When your friend registers and places their 1st meal order, you automatically earn a <strong style={{ color: '#ffffff' }}>50% OFF Discount Credit</strong> for your next order!
          </p>

          <div style={{
            marginTop: 20,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 10,
            background: 'rgba(0, 0, 0, 0.2)',
            border: '1px solid rgba(255, 255, 255, 0.25)',
            padding: '8px 16px',
            borderRadius: 12,
            fontSize: 13,
            fontWeight: 600,
            color: '#ffffff'
          }}>
            <span className="msym" style={{ color: '#4ade80', fontSize: 18 }}>verified</span>
            Rule: Credit added to your account ONLY when friend places 1st meal order
          </div>
        </div>

        {/* Right Badge Graphic */}
        <div style={{
          width: 110,
          height: 110,
          borderRadius: 28,
          background: 'linear-gradient(135deg, rgba(255,255,255,0.15) 0%, rgba(255,255,255,0.05) 100%)',
          backdropFilter: 'blur(16px)',
          border: '1px solid rgba(255, 255, 255, 0.25)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: '0 12px 30px rgba(0, 0, 0, 0.25)',
          zIndex: 2,
          position: 'relative'
        }}>
          <span className="msym" style={{ fontSize: 52, color: '#fde047', filter: 'drop-shadow(0 4px 10px rgba(253, 224, 71, 0.4))' }}>card_giftcard</span>
          <span style={{ fontSize: 11, fontWeight: 800, color: '#ffffff', letterSpacing: 1, marginTop: 4, textTransform: 'uppercase' }}>50% CREDIT</span>
        </div>
      </div>

      {/* ── Stats Cards Row ─────────────────────────────────────────────── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 }}>
        
        {/* Friends Referred */}
        <div style={{
          background: '#ffffff',
          border: '1px solid var(--outline-variant, #e2e8f0)',
          borderRadius: 18,
          padding: '22px 24px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          boxShadow: '0 4px 14px rgba(0,0,0,0.03)',
          transition: 'all 0.2s ease'
        }}>
          <div>
            <div style={{ fontSize: 13, color: '#64748b', fontWeight: 600, marginBottom: 4 }}>Friends Referred</div>
            <div style={{ fontSize: 28, fontWeight: 800, color: '#0f172a' }}>
              {profile?.referrals_count || 0}
            </div>
            <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4 }}>Total accounts created</div>
          </div>
          <div style={{
            width: 52,
            height: 52,
            borderRadius: 16,
            background: '#fef3c7',
            color: '#d97706',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: 'inset 0 2px 4px rgba(0,0,0,0.04)'
          }}>
            <span className="msym" style={{ fontSize: 26 }}>group_add</span>
          </div>
        </div>

        {/* 50% Discount Credits */}
        <div style={{
          background: '#ffffff',
          border: '1px solid var(--outline-variant, #e2e8f0)',
          borderRadius: 18,
          padding: '22px 24px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          boxShadow: '0 4px 14px rgba(0,0,0,0.03)'
        }}>
          <div>
            <div style={{ fontSize: 13, color: '#64748b', fontWeight: 600, marginBottom: 4 }}>50% Discount Credits</div>
            <div style={{ fontSize: 28, fontWeight: 800, color: '#16a34a' }}>
              {profile?.referral_discount_credits || 0}
            </div>
            <div style={{ fontSize: 11, color: '#16a34a', fontWeight: 600, marginTop: 4 }}>Ready to use on next order</div>
          </div>
          <div style={{
            width: 52,
            height: 52,
            borderRadius: 16,
            background: '#dcfce7',
            color: '#16a34a',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: 'inset 0 2px 4px rgba(0,0,0,0.04)'
          }}>
            <span className="msym" style={{ fontSize: 26 }}>local_offer</span>
          </div>
        </div>

        {/* Next Reward Requirement Status */}
        <div style={{
          background: '#ffffff',
          border: '1px solid var(--outline-variant, #e2e8f0)',
          borderRadius: 18,
          padding: '22px 24px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          boxShadow: '0 4px 14px rgba(0,0,0,0.03)'
        }}>
          <div>
            <div style={{ fontSize: 13, color: '#64748b', fontWeight: 600, marginBottom: 4 }}>Perks Status</div>
            <div style={{ fontSize: 16, fontWeight: 700, color: '#ea580c' }}>
              Unlimited Invites
            </div>
            <div style={{ fontSize: 11, color: '#64748b', marginTop: 4 }}>Earn 1 credit per order placed</div>
          </div>
          <div style={{
            width: 52,
            height: 52,
            borderRadius: 16,
            background: '#ffedd5',
            color: '#ea580c',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}>
            <span className="msym" style={{ fontSize: 26 }}>auto_awesome</span>
          </div>
        </div>

      </div>

      {/* ── Referral Options (Code & Link) ────────────────────────────────── */}
      <div style={{
        background: '#ffffff',
        border: '1px solid var(--outline-variant, #e2e8f0)',
        borderRadius: 22,
        padding: '30px',
        display: 'flex',
        flexDirection: 'column',
        gap: 24,
        boxShadow: '0 6px 20px rgba(0,0,0,0.03)'
      }}>
        <div>
          <h3 style={{ margin: '0 0 4px 0', fontSize: 20, fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="msym" style={{ color: 'var(--primary, #ea580c)', fontSize: 24 }}>share</span>
            Share & Invite Options
          </h3>
          <p style={{ margin: 0, fontSize: 13, color: '#64748b' }}>
            Choose your preferred method to invite friends and colleagues.
          </p>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 20 }}>
          
          {/* Option 1: Referral Code Box */}
          <div style={{
            background: '#f8fafc',
            border: '1.5px solid #e2e8f0',
            borderRadius: 18,
            padding: '24px',
            display: 'flex',
            flexDirection: 'column',
            gap: 16
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: '#334155', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                Option 1: Referral Code
              </span>
              <span style={{ fontSize: 11, background: '#ffedd5', color: '#ea580c', padding: '3px 10px', borderRadius: 8, fontWeight: 700 }}>
                Unique Code
              </span>
            </div>

            <div style={{
              background: '#ffffff',
              border: '2px dashed #ea580c',
              borderRadius: 14,
              padding: '14px 18px',
              textAlign: 'center',
              fontFamily: 'monospace, sans-serif',
              fontSize: 26,
              fontWeight: 800,
              letterSpacing: 4,
              color: '#ea580c',
              boxShadow: 'inset 0 2px 4px rgba(0,0,0,0.02)'
            }}>
              {refCode}
            </div>

            <button
              onClick={handleCopyCode}
              disabled={!isCodeValid}
              style={{
                padding: '12px 18px',
                fontSize: 14,
                fontWeight: 700,
                color: '#ffffff',
                background: !isCodeValid ? '#94a3b8' : (copiedCode ? '#16a34a' : 'var(--primary, #ea580c)'),
                border: 'none',
                borderRadius: 12,
                cursor: !isCodeValid ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                transition: 'all 0.2s ease',
                boxShadow: copiedCode ? '0 4px 14px rgba(22, 163, 74, 0.3)' : '0 4px 14px rgba(234, 88, 12, 0.25)'
              }}
            >
              <span className="msym" style={{ fontSize: 20 }}>{copiedCode ? 'check_circle' : 'content_copy'}</span>
              {copiedCode ? 'Code Copied to Clipboard!' : 'Copy Referral Code'}
            </button>
          </div>

          {/* Option 2: Referral Link Box + WhatsApp Share */}
          <div style={{
            background: '#f8fafc',
            border: '1.5px solid #e2e8f0',
            borderRadius: 18,
            padding: '24px',
            display: 'flex',
            flexDirection: 'column',
            gap: 16
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: '#334155', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                Option 2: Direct Share Link
              </span>
              <span style={{ fontSize: 11, background: '#e0f2fe', color: '#0284c7', padding: '3px 10px', borderRadius: 8, fontWeight: 700 }}>
                1-Click Invite
              </span>
            </div>

            <div style={{
              background: '#ffffff',
              border: '1px solid #cbd5e1',
              borderRadius: 12,
              padding: '12px 14px',
              fontSize: 12,
              color: '#475569',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              fontFamily: 'monospace, sans-serif'
            }}>
              {refLink}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <button
                onClick={handleCopyLink}
                disabled={!isCodeValid}
                style={{
                  padding: '12px 14px',
                  fontSize: 13,
                  fontWeight: 700,
                  color: '#ffffff',
                  background: !isCodeValid ? '#94a3b8' : (copiedLink ? '#16a34a' : '#0284c7'),
                  border: 'none',
                  borderRadius: 12,
                  cursor: !isCodeValid ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                  transition: 'all 0.2s ease',
                  boxShadow: copiedLink ? '0 4px 12px rgba(22, 163, 74, 0.25)' : '0 4px 12px rgba(2, 132, 199, 0.2)'
                }}
              >
                <span className="msym" style={{ fontSize: 18 }}>{copiedLink ? 'check' : 'link'}</span>
                {copiedLink ? 'Link Copied!' : 'Copy Link'}
              </button>

              <a
                href={isCodeValid ? whatsappUrl : '#'}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  padding: '12px 14px',
                  fontSize: 13,
                  fontWeight: 700,
                  color: '#ffffff',
                  background: !isCodeValid ? '#94a3b8' : '#25D366',
                  borderRadius: 12,
                  textDecoration: 'none',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                  boxShadow: '0 4px 12px rgba(37, 211, 102, 0.25)',
                  pointerEvents: !isCodeValid ? 'none' : 'auto'
                }}
              >
                <span className="msym" style={{ fontSize: 18 }}>chat</span>
                WhatsApp
              </a>
            </div>
          </div>

        </div>
      </div>

      {/* ── Step-By-Step How It Works ────────────────────────────────────── */}
      <div style={{
        background: '#ffffff',
        border: '1px solid var(--outline-variant, #e2e8f0)',
        borderRadius: 22,
        padding: '30px',
        display: 'flex',
        flexDirection: 'column',
        gap: 20,
        boxShadow: '0 4px 16px rgba(0,0,0,0.02)'
      }}>
        <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#0f172a' }}>
          How the Referral Discount Program Works
        </h3>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 20 }}>
          
          <div style={{
            background: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: 16,
            padding: '20px',
            display: 'flex',
            flexDirection: 'column',
            gap: 12
          }}>
            <div style={{
              width: 36,
              height: 36,
              borderRadius: '50%',
              background: 'linear-gradient(135deg, #ea580c, #f97316)',
              color: '#ffffff',
              fontWeight: 800,
              fontSize: 15,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 4px 10px rgba(234, 88, 12, 0.25)'
            }}>1</div>
            <div>
              <strong style={{ fontSize: 15, color: '#0f172a', display: 'block', marginBottom: 4 }}>Share Your Code or Link</strong>
              <span style={{ fontSize: 13, color: '#64748b', lineHeight: 1.5 }}>Send your referral code or direct signup link to your friends, family, or colleagues.</span>
            </div>
          </div>

          <div style={{
            background: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: 16,
            padding: '20px',
            display: 'flex',
            flexDirection: 'column',
            gap: 12
          }}>
            <div style={{
              width: 36,
              height: 36,
              borderRadius: '50%',
              background: 'linear-gradient(135deg, #0284c7, #38bdf8)',
              color: '#ffffff',
              fontWeight: 800,
              fontSize: 15,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 4px 10px rgba(2, 132, 199, 0.25)'
            }}>2</div>
            <div>
              <strong style={{ fontSize: 15, color: '#0f172a', display: 'block', marginBottom: 4 }}>Friend Orders 1st Meal</strong>
              <span style={{ fontSize: 13, color: '#64748b', lineHeight: 1.5 }}>Your friend creates an account and places their first meal order.</span>
            </div>
          </div>

          <div style={{
            background: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: 16,
            padding: '20px',
            display: 'flex',
            flexDirection: 'column',
            gap: 12
          }}>
            <div style={{
              width: 36,
              height: 36,
              borderRadius: '50%',
              background: 'linear-gradient(135deg, #16a34a, #4ade80)',
              color: '#ffffff',
              fontWeight: 800,
              fontSize: 15,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 4px 10px rgba(22, 163, 74, 0.25)'
            }}>3</div>
            <div>
              <strong style={{ fontSize: 15, color: '#16a34a', display: 'block', marginBottom: 4 }}>You Earn 50% Credit</strong>
              <span style={{ fontSize: 13, color: '#64748b', lineHeight: 1.5 }}>As soon as their meal order is placed, 1x 50% Discount Credit is credited to your account!</span>
            </div>
          </div>

        </div>
      </div>

    </div>
  )
}

