import { Link, useLocation } from 'react-router-dom'
import { Mail, ShieldCheck } from 'lucide-react'
import { Button } from '../components/ui/Button'

interface Section {
  heading: string
  paragraphs: string[]
  bullets?: string[]
}

interface Content {
  title: string
  eyebrow: string
  intro: string
  sections: Section[]
}

const CONTENT: Record<string, Content> = {
  privacy: {
    title: 'Privacy policy',
    eyebrow: 'Legal',
    intro:
      'OpenBarter is built to keep exchanges local without exposing the personal details you share with the platform.',
    sections: [
      {
        heading: 'What we collect',
        paragraphs: [
          'We store the account details you provide: name, email address, optional phone number, city, locality, bio and profile photo. We also store listings, exchange requests, messages, reviews, reports and notifications needed to operate the marketplace.',
        ],
      },
      {
        heading: 'What is public',
        paragraphs: [
          'Your name, city, locality, bio, profile photo, listings, completed-exchange count and ratings are public. Your email address, phone number and exact address are never shown publicly.',
        ],
        bullets: [
          'Email addresses are used for sign-in and account communication.',
          'Phone numbers are private and only used by support if needed.',
          'Locality is shown at neighbourhood level, not a street address.',
        ],
      },
      {
        heading: 'Your controls',
        paragraphs: [
          'You can edit your profile at any time, archive listings, withdraw pending requests and report content. Contact support to request account deactivation. Completed exchange history is preserved to keep both parties’ records accurate.',
        ],
      },
    ],
  },
  terms: {
    title: 'Terms of use',
    eyebrow: 'Legal',
    intro:
      'By using OpenBarter you agree to trade fairly, meet in good faith and respect other members of the community.',
    sections: [
      {
        heading: 'No money, no auctions',
        paragraphs: [
          'OpenBarter is a product-for-product barter marketplace. Listings must not request payment, cash adjustments or auctions. Reference values are informational only and must not be presented as a selling price.',
        ],
      },
      {
        heading: 'Prohibited items',
        paragraphs: [
          'Weapons, ammunition, explosives, drugs, prescription medicines, stolen goods, counterfeits, human organs, live animals and adult content are not allowed. Listings can be removed and accounts suspended for violations.',
        ],
      },
      {
        heading: 'Exchanges and confirmations',
        paragraphs: [
          'Accepting a request reserves both products. Once both participants confirm the physical handover, the exchange is completed and the products are recorded as exchanged. Reviews are allowed only after completion. OpenBarter does not guarantee the condition, legality or safety of any item; members must inspect items in person.',
        ],
      },
      {
        heading: 'Your account',
        paragraphs: [
          'You are responsible for the security of your credentials and for the content you post. Administrators may moderate listings, resolve reports and suspend accounts that break these terms.',
        ],
      },
    ],
  },
  safety: {
    title: 'Safety guidelines',
    eyebrow: 'Community',
    intro:
      'A good swap is a safe swap. These habits keep OpenBarter a place people trust.',
    sections: [
      {
        heading: 'Before the handover',
        paragraphs: [
          'Use OpenBarter chat to confirm condition, included parts and any defects. Ask for extra photos if needed. Never share OTPs, bank details or payment information — OpenBarter exchanges never involve money.',
        ],
      },
      {
        heading: 'At the handover',
        paragraphs: [
          'Meet in a public, well-lit place such as a café, metro station or community centre. Bring a friend if possible. Inspect both items carefully before confirming. Only confirm the handover once you have received the other product.',
        ],
      },
      {
        heading: 'If something feels wrong',
        paragraphs: [
          'Cancel the exchange from the exchange page and tell the other member why. Report harassment, fraud or prohibited items using the report link. If you are in immediate danger, contact local authorities first.',
        ],
      },
    ],
  },
  support: {
    title: 'Help centre',
    eyebrow: 'Support',
    intro:
      'Answers to the questions new members ask most often. Still stuck? Email the team.',
    sections: [
      {
        heading: 'How does an exchange actually work?',
        paragraphs: [
          'Find a listing you like, open it and choose “Send exchange request”. Offer one of your own available products. Once the owner accepts, both products are reserved, a conversation opens and you agree on a handover. Both people confirm after the handover and can then review each other.',
        ],
      },
      {
        heading: 'Why can’t I request my own listing?',
        paragraphs: [
          'An exchange needs two people and two products. Offer one of your other listings when requesting someone else’s product.',
        ],
      },
      {
        heading: 'What happens to my listing after acceptance?',
        paragraphs: [
          'It becomes reserved and disappears from public discovery until the exchange completes or is cancelled. If cancelled, both listings become available again. If completed, both become exchanged and cannot be reused.',
        ],
      },
      {
        heading: 'Can I use OpenBarter without paying?',
        paragraphs: [
          'Yes. There are no payment gateways, cash adjustments or auction mechanics. The reference value shown on a listing is only a comparison aid.',
        ],
      },
    ],
  },
}

export function InfoPage({ kind }: { kind: string }) {
  const location = useLocation()
  const content = CONTENT[kind] ?? CONTENT.support
  return (
    <div className="page-shell max-w-3xl py-10 sm:py-14">
      <p className="eyebrow">{content.eyebrow}</p>
      <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
        {content.title}
      </h1>
      <p className="mt-3 text-sm leading-relaxed text-muted">{content.intro}</p>

      <div className="mt-8 space-y-8">
        {content.sections.map((section) => (
          <section key={section.heading}>
            <h2 className="font-display text-lg font-bold text-ink">{section.heading}</h2>
            <div className="mt-2 space-y-2">
              {section.paragraphs.map((paragraph) => (
                <p key={paragraph} className="text-sm leading-relaxed text-muted">
                  {paragraph}
                </p>
              ))}
              {section.bullets && (
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted">
                  {section.bullets.map((bullet) => (
                    <li key={bullet}>{bullet}</li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        ))}
      </div>

      <div className="mt-10 rounded-2xl border border-brand-200 bg-brand-50 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="size-5 text-brand-700" />
            <div>
              <p className="text-sm font-semibold text-brand-950">Need a hand?</p>
              <p className="text-xs text-brand-900/70">The support team reads every message.</p>
            </div>
          </div>
          <a href="mailto:support@openbarter.dev">
            <Button variant="outline" size="sm">
              <Mail className="size-4" />
              Email support
            </Button>
          </a>
        </div>
      </div>

      <div className="mt-8 flex flex-wrap gap-2">
        <Link to="/explore"><Button variant="outline">Explore listings</Button></Link>
        <Link to="/"><Button variant="ghost">Back home</Button></Link>
        {location.pathname !== '/terms' && <Link to="/terms"><Button variant="ghost">Terms</Button></Link>}
        {location.pathname !== '/privacy' && <Link to="/privacy"><Button variant="ghost">Privacy</Button></Link>}
      </div>
    </div>
  )
}
