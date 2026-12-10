import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { SITE } from '../config/site'

// Terms, privacy, refund and contact pages. Written in plain English and kept
// to what the app actually does; update them when the product changes.
// Payment providers (Dodo Payments) check these pages before approving payouts.

const Email = () => <a href={`mailto:${SITE.supportEmail}`}>{SITE.supportEmail}</a>
const operator = `${SITE.name} is operated by ${SITE.owner}, ${SITE.country}`

const DOCS = {
  terms: {
    title: 'Terms of service',
    intro: (
      <>
        These terms cover your use of {SITE.name}, the goal and task planner at {SITE.url.replace('https://', '')}.{' '}
        {operator} (“we”, “us”). By creating an account or using {SITE.name}, you agree to these terms.
      </>
    ),
    sections: [
      ['Your account', [
        'You need an account to use BlueSpace. Use a real email address and keep your password private. You are responsible for what happens under your account.',
        'If you are under 18, use BlueSpace only with the consent of a parent or guardian.',
      ]],
      ['What BlueSpace does', [
        'BlueSpace helps you turn goals into daily tasks and keep track of them. It uses AI (Google Gemini) to write plans and suggestions.',
        'AI output can be wrong or incomplete. Use your own judgement. BlueSpace is not professional, medical, legal or financial advice, and we cannot promise any exam, business or personal result.',
      ]],
      ['Plans and payments', [
        'The Free plan costs nothing and has the limits shown in the pricing section of our home page. Pro is a paid subscription, billed monthly or yearly.',
        'Payments are processed by Dodo Payments, our merchant of record. Dodo charges you, handles sales tax, VAT or GST, and sends your invoice. Your local currency and any tax are shown at checkout before you pay.',
        'Pro renews automatically at the end of each billing period until you cancel. You can cancel at any time from Manage billing in the app. Pro stays on until the end of the period you have paid for.',
        'If we change the Pro price, we will tell you before the new price applies to your next renewal.',
        <>Refunds are covered by our <Link to="/refund-policy">refund policy</Link>.</>,
      ]],
      ['Fair use', [
        'Do not try to break, overload or get around BlueSpace’s limits, use it for anything illegal or abusive, or resell access to it.',
        'Each plan includes a monthly number of AI requests, shown in the pricing section. Pro’s allowance is a fair-use limit that keeps the service affordable for everyone.',
      ]],
      ['Your content', [
        'Your tasks, goals and notes belong to you. You allow us to store and process them only to run BlueSpace for you, for example by sending a goal to the AI to build your plan.',
      ]],
      ['Closing an account', [
        <>You can stop using BlueSpace at any time and ask us to delete your account by emailing <Email />.</>,
        'We may suspend or close accounts that break these terms.',
      ]],
      ['Availability and liability', [
        'We work to keep BlueSpace running, but it is provided “as is”, without a promise that it will always be available or free of errors.',
        'As far as the law allows, we are not liable for indirect losses, and our total liability to you is limited to the amount you paid us in the 12 months before the claim.',
      ]],
      ['Changes to these terms', [
        'We may update these terms. If a change is significant, we will tell you by email or in the app before it takes effect.',
      ]],
      ['Law', [
        'These terms are governed by the laws of India.',
      ]],
    ],
  },

  privacy: {
    title: 'Privacy policy',
    intro: (
      <>
        This policy explains what {SITE.name} collects, why, and the choices you have. {operator}.
      </>
    ),
    sections: [
      ['What we collect', [
        'Account details: your email address, name and preferred language. Your password is stored securely by our login provider, Supabase. We never see it in plain text.',
        'What you put in the app: tasks, notes, goals, plans, and the prompts you send to the AI along with its answers.',
        'Usage counts: how many AI requests you have made this month, so we can apply your plan’s limit.',
        'Billing details: your subscription status, billing email and the customer and subscription IDs from Dodo Payments. Your card details go to Dodo Payments only. We never see or store them.',
        'Telegram, only if you connect it: your Telegram chat ID, reminder time, time zone and language.',
        'In your browser: your login session, theme and language are saved in your browser’s local storage. We do not use advertising cookies, trackers or analytics.',
      ]],
      ['How we use it', [
        'To run your account, build your plans with AI, apply plan limits, process your subscription, send the reminders you asked for, and answer your emails. We do not sell your data and do not use it for advertising.',
      ]],
      ['Who we share it with', [
        'Only these service providers, and only what each needs to do its job:',
        'Supabase: database and login. Google (Gemini API): the goal or prompt text needed to write your plan or suggestion. Dodo Payments: payments, tax and invoices. Telegram: reminder messages, if you connect it. Render and Vercel: hosting for the app.',
        'These providers may process data outside India.',
      ]],
      ['How long we keep it', [
        'We keep your data while your account is open. When you ask us to delete your account, we delete it and its content within 30 days, apart from records we must keep for tax or legal reasons. Payment records are also kept by Dodo Payments.',
      ]],
      ['Your choices', [
        <>You can ask to see, correct or delete your data at any time. Email <Email /> from the address on your account.</>,
        'If you are under 18, use BlueSpace only with the consent of a parent or guardian.',
      ]],
      ['Security', [
        'Data travels over HTTPS, and our database only lets each account read its own rows. No system is perfectly secure. If you find a problem, please tell us.',
      ]],
      ['Changes to this policy', [
        'If we change how we use your data, we will update this page and tell you by email or in the app before the change takes effect.',
      ]],
    ],
  },

  refund: {
    title: 'Refund policy',
    intro: <>We want Pro to be worth it. If it isn’t, here is how refunds work.</>,
    sections: [
      [`${SITE.refundDays}-day refund on your first payment`, [
        `If you are not happy with Pro, email us within ${SITE.refundDays} days of your first Pro payment and we will refund it in full. This covers the first payment of a monthly or a yearly subscription.`,
      ]],
      ['Renewals', [
        'Renewal payments are not refunded. You can cancel at any time from Manage billing in the app, so you are not charged again. Pro stays on until the end of the period you have paid for.',
      ]],
      ['Charges made by mistake', [
        'If you were charged twice or charged by mistake, email us and we will refund the extra charge.',
      ]],
      ['How to ask for a refund', [
        <>Email <Email /> from the address on your BlueSpace account and include the date of the payment.</>,
        'Refunds go back to your original payment method through Dodo Payments, our merchant of record. Your bank may take a few working days to show it. After a refund, your account moves back to the Free plan.',
      ]],
    ],
  },

  contact: {
    title: 'Contact',
    intro: <>Questions, refunds, or deleting your account: we read every email.</>,
    sections: [
      ['Email', [
        <>Write to <Email />. Please send it from the email on your BlueSpace account so we can find your account quickly.</>,
      ]],
      ['Who runs BlueSpace', [
        `${operator}. Payments are processed by Dodo Payments, our merchant of record.`,
      ]],
    ],
  },
}

const LINKS = [
  ['/terms', 'Terms'],
  ['/privacy', 'Privacy'],
  ['/refund-policy', 'Refund policy'],
  ['/contact', 'Contact'],
]

export default function LegalPage({ doc }) {
  const page = DOCS[doc]

  useEffect(() => {
    document.title = `${page.title} | ${SITE.name}`
    window.scrollTo(0, 0)
    return () => { document.title = 'BlueSpace: AI goal planner that fixes your plan when you miss a day' }
  }, [page.title])

  return (
    <article className="legal" lang="en">
      <h1>{page.title}</h1>
      {doc !== 'contact' && <p className="legal-updated">Last updated {SITE.legalUpdated}</p>}
      <p className="legal-intro">{page.intro}</p>
      {page.sections.map(([heading, paragraphs]) => (
        <section key={heading}>
          <h2>{heading}</h2>
          {paragraphs.map((p, i) => <p key={i}>{p}</p>)}
        </section>
      ))}
      {doc !== 'contact' && (
        <section>
          <h2>Contact</h2>
          <p>Questions about this page? Email <Email />.</p>
        </section>
      )}
      <nav className="legal-nav" aria-label="Legal pages">
        <Link to="/">← BlueSpace home</Link>
        {LINKS.filter(([to]) => to !== `/${doc === 'refund' ? 'refund-policy' : doc}`).map(([to, label]) => (
          <Link key={to} to={to}>{label}</Link>
        ))}
      </nav>
    </article>
  )
}
