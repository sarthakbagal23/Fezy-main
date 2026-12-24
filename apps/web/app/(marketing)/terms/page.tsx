import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Terms of Service — Fezy",
  description: "Terms of Service for Fezy (usemuse.dev).",
  alternates: { canonical: "/terms" }
};

export default function TermsPage(): JSX.Element {
  return (
    <div className="lp">
      <header className="lp-nav">
        <Link className="lp-wordmark" href="/">
          <Image alt="Fezy" height={30} priority src="/logo.png" width={30} />
          Fezy
        </Link>
        <nav aria-label="Marketing navigation" className="lp-nav__links">
          <Link href="/login">Log in</Link>
          <Link className="lp-nav__cta lp-nav__cta--purple" href="/signup">Get started</Link>
        </nav>
      </header>

      <div className="lp-prose-page">
        <div className="lp-prose-page__inner">
          <div className="lp-prose-page__header">
            <p className="lp-label">Legal</p>
            <h1 className="lp-prose-page__title">Terms of Service</h1>
            <p className="lp-prose-page__meta">
              <strong>Fezy (usemuse.dev)</strong><br />
              Effective Date: September 29, 2026 &nbsp;·&nbsp; Last Updated: September 29, 2026
            </p>
          </div>

          <div className="lp-prose">
            <p>
              These Terms of Service (&quot;Terms&quot;) govern your access to and use of Fezy
              (&quot;Fezy&quot; or the &quot;Service&quot;), operated by Faiz Khan (&quot;I,&quot; &quot;me,&quot; or &quot;my&quot;),
              based in Georgia, United States. By creating an account or using the Service,
              you agree to these Terms.
            </p>

            <h2>1. The Service</h2>
            <p>
              Fezy is a web-based control layer for connected developer services. Depending on
              the integrations you choose, Fezy can help you inspect and act on GitHub
              repositories, Supabase projects, Vercel projects and deployments, and Google
              Calendar data. Fezy may also provide monitoring, notifications, site-generation,
              and natural-language task-routing features.
            </p>

            <h2>2. Accounts and eligibility</h2>
            <p>
              You must be at least 13 years old to use Fezy. You are responsible for providing
              accurate account information, maintaining the confidentiality of your account,
              and all activity that occurs through it. If you use Fezy for an organization, you
              represent that you are authorized to accept these Terms on that organization&apos;s
              behalf.
            </p>

            <h2>3. Connected integrations and your authorization</h2>
            <p>
              You may connect third-party accounts to Fezy. You may only connect accounts,
              repositories, databases, deployments, calendars, and other resources that you
              own or are authorized to access. You remain responsible for the permissions you
              grant to Fezy and for actions performed through your connected accounts.
            </p>
            <p>
              Some Fezy actions can change data or systems, including editing repositories,
              changing database settings, creating records, or triggering deployments. Review
              a proposed action and its consequences before you run it. Disconnecting an
              integration removes Fezy&apos;s stored connection credentials; you may also revoke
              access directly with the relevant provider.
            </p>

            <h2>4. Google Calendar</h2>
            <p>
              If you connect Google Calendar, Fezy requests read-only access to calendars you
              select so it can provide calendar summaries and find events you ask it about.
              Fezy does not use this connection to create, edit, or delete calendar events.
              Your use of Google services is also governed by Google&apos;s applicable terms and
              privacy policies.
            </p>

            <h2>5. Acceptable use</h2>
            <p>You agree not to use Fezy to:</p>
            <ul>
              <li>Violate applicable law or another party&apos;s rights;</li>
              <li>Access data, systems, or accounts without authorization;</li>
              <li>Interfere with, disrupt, probe, or abuse the Service or its infrastructure;</li>
              <li>Use the Service to harm, harass, defraud, or mislead others; or</li>
              <li>Reverse engineer, decompile, or attempt to extract the Service&apos;s source code except where applicable law permits it.</li>
            </ul>

            <h2>6. Third-party services and AI-assisted routing</h2>
            <p>
              Fezy relies on third-party providers to operate the Service and to connect the
              services you choose. Those providers&apos; terms and policies apply to their
              services. Natural-language requests may be processed by an AI provider to route
              your request to a Fezy skill. Do not include secrets or other information you do
              not want processed for that purpose.
            </p>

            <h2>7. Ownership</h2>
            <p>
              Fezy and its software, branding, and materials are owned by Faiz Khan or the
              applicable licensors. You retain your rights in the data, code, and content from
              your connected services. You grant Fezy the limited permission needed to process
              that material solely to operate the Service for you.
            </p>

            <h2>8. Availability and changes</h2>
            <p>
              Fezy may change, suspend, or discontinue features, integrations, or the Service
              at any time. I will make reasonable efforts to provide notice of material changes
              when practical. You may stop using Fezy at any time.
            </p>

            <h2>9. Disclaimers</h2>
            <p>
              The Service is provided &quot;as is&quot; and &quot;as available&quot; without warranties of any
              kind, express or implied. Fezy may make mistakes, surface incomplete information,
              or be unavailable. It is not a substitute for your own review, backups, security
              practices, or professional advice. Use particular care with production systems
              and destructive actions.
            </p>

            <h2>10. Limitation of liability</h2>
            <p>
              To the fullest extent permitted by law, Faiz Khan will not be liable for indirect,
              incidental, special, consequential, exemplary, or punitive damages, or for loss
              of data, profits, goodwill, or business opportunity arising from your use of, or
              inability to use, the Service.
            </p>

            <h2>11. Changes to these Terms</h2>
            <p>
              I may update these Terms from time to time. The Last Updated date above reflects
              the latest version. Continuing to use Fezy after updated Terms take effect means
              you accept them.
            </p>

            <h2>12. Governing law</h2>
            <p>
              These Terms are governed by the laws of the State of Georgia, United States,
              without regard to conflict-of-law principles.
            </p>

            <h2>13. Contact</h2>
            <p>
              Questions about these Terms can be sent to:<br />
              Faiz Khan<br />
              <a href="mailto:faiz@usemuse.dev">faiz@usemuse.dev</a><br />
              <a href="https://usemuse.dev" rel="noreferrer" target="_blank">usemuse.dev</a>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
