import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy Policy — Fezy",
  description: "Privacy Policy for Fezy (usemuse.dev).",
  alternates: { canonical: "/privacy" }
};

export default function PrivacyPage(): JSX.Element {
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
            <h1 className="lp-prose-page__title">Privacy Policy</h1>
            <p className="lp-prose-page__meta">
              <strong>Fezy (usemuse.dev)</strong><br />
              Effective Date: September 29, 2026 &nbsp;·&nbsp; Last Updated: September 29, 2026
            </p>
          </div>

          <div className="lp-prose">
            <p>
              This Privacy Policy explains how Fezy collects, uses, and protects information
              when you visit usemuse.dev, create an account, or connect a service. Fezy is
              operated by Faiz Khan in Georgia, United States. Questions can be sent to{" "}
              <a href="mailto:faiz@usemuse.dev">faiz@usemuse.dev</a>.
            </p>

            <h2>Information Fezy collects</h2>
            <h3>Account and security information</h3>
            <p>
              Fezy collects your email address, account identifier, and account-creation data.
              Password authentication is managed by Supabase Auth. To verify a new account,
              Fezy temporarily stores a hashed email-verification code and related expiry and
              rate-limit information.
            </p>

            <h3>Workspace, task, and product information</h3>
            <p>
              Fezy stores workspace settings; connected-service metadata; sites created through
              Fezy; project updates; notification preferences; push-subscription details; and
              records needed to run, display, secure, and troubleshoot tasks. Task records can
              include the skill and action used, parameters, status, errors, and results. For
              example, those records may include repository, table, deployment, or calendar
              references you provide or select.
            </p>
            <p>
              Fezy also collects limited technical and abuse-prevention data, such as rate-limit
              records, and product-usage events associated with onboarding and service use.
            </p>

            <h3>Connected integration data</h3>
            <p>
              When you connect GitHub, Supabase, Vercel, or Google Calendar, Fezy receives the
              access credentials and data necessary to provide the feature you requested. This
              can include repository and file information, database schema or rows, deployment
              and project information, and Google Calendar event and calendar information.
              Google Calendar access is read-only.
            </p>
            <p>
              Connection credentials are encrypted at rest before storage and decrypted in
              memory only when needed to perform an authorized task or monitoring check. They
              are not returned to your browser. Disconnecting an integration deletes the stored
              credentials for that connection.
            </p>

            <h3>Visits to sites you publish</h3>
            <p>
              Sites published with Fezy report page views, link clicks and waitlist signups so
              you can see your numbers. The counter sets no cookies and Fezy does not store
              visitors&rsquo; IP addresses or email addresses with these events. It records the
              type of event, the time, the source (from a ?ref= or utm tag, or the referring
              site&rsquo;s name) and, for clicks, the destination without its query string.
              You can turn it off by removing the tracking script from your site&rsquo;s code.
            </p>
            <h3>Brand details and check-ins</h3>
            <p>
              If you save a product name, description, audience or tone, Fezy stores it and
              includes it in requests to AI providers when making content for you. The weekly
              check-in is off unless you turn it on, and you can turn it off in Settings.
            </p>

            <h2>How Fezy uses information</h2>
            <ul>
              <li>To create and secure your account and workspace;</li>
              <li>To connect the third-party services you choose and perform your requests;</li>
              <li>To show task results, monitor connected projects, and send requested notifications;</li>
              <li>To prevent abuse, protect the Service, and diagnose reliability or security issues; and</li>
              <li>To improve Fezy&apos;s product experience and respond to support requests.</li>
            </ul>
            <p>
              Fezy does not sell personal information or use connected-service data for
              advertising.
            </p>

            <h2>AI-assisted requests</h2>
            <p>
              When you use Fezy&apos;s natural-language interface, your request and limited recent
              context may be sent to an AI provider to identify the Fezy skill and action that
              can handle it. Do not submit secrets or other sensitive information you do not
              want processed for this purpose.
            </p>

            <h2>Google Calendar data and Limited Use</h2>
            <p>
              Fezy uses Google Calendar data only to provide the calendar features you ask for,
              such as summarizing your schedule or finding an event. Fezy does not use Google
              Calendar data for advertising, does not sell it, and does not allow humans to read
              it except where necessary for security, legal compliance, or to investigate abuse.
              Fezy&apos;s use and transfer of information received from Google APIs adheres to the{" "}
              <a
                href="https://developers.google.com/terms/api-services-user-data-policy"
                rel="noreferrer"
                target="_blank"
              >
                Google API Services User Data Policy
              </a>
              , including the Limited Use requirements.
            </p>

            <h2>Service providers and disclosures</h2>
            <p>
              Fezy uses trusted providers to operate the Service and to connect services you
              choose. Depending on your use, these include:
            </p>
            <table className="lp-prose__table">
              <thead>
                <tr><th>Provider</th><th>Purpose</th></tr>
              </thead>
              <tbody>
                <tr><td>Supabase</td><td>Authentication, database, and secure data storage</td></tr>
                <tr><td>Vercel</td><td>Application hosting, web analytics, and connected deployment features</td></tr>
                <tr><td>Cloudflare</td><td>Turnstile bot protection for account and verification forms</td></tr>
                <tr><td>GitHub</td><td>Connected repository and codebase features</td></tr>
                <tr><td>Google</td><td>Connected Google Calendar features and aggregate Search Console data</td></tr>
                <tr><td>Groq</td><td>Natural-language request routing</td></tr>
                <tr><td>Fish Audio</td><td>Reel voiceover narration</td></tr>
                <tr><td>Resend</td><td>Transactional email, including verification and alert emails</td></tr>
              </tbody>
            </table>
            <h2>Cookies and similar technologies</h2>
            <p>
              Fezy uses strictly necessary authentication cookies after you sign in to keep your
              session secure. We use Cloudflare Turnstile to protect account forms from automated
              abuse. Vercel Web Analytics uses anonymized, cookie-free measurement. We do not use
              advertising or cross-site tracking cookies.
            </p>
            <p>
              We may also disclose information when required by law, to protect the rights and
              safety of Fezy or others, or as part of a business transfer. We do not share your
              information with third parties for their own marketing.
            </p>

            <h2>Retention and deletion</h2>
            <p>
              Account and workspace information is generally retained while your account is
              active. Integration credentials are retained until you disconnect the integration.
              Operational, security, and task records are retained for as long as reasonably
              necessary to provide the Service, resolve disputes, protect against abuse, and
              meet legal obligations. You may request deletion of your account and associated
              personal data by emailing <a href="mailto:faiz@usemuse.dev">faiz@usemuse.dev</a>.
            </p>

            <h2>Security</h2>
            <p>
              Fezy uses encrypted HTTPS connections in transit, encryption at rest for stored
              integration credentials, access controls, and workspace-scoped database policies.
              No security method is perfect, so please use strong account credentials and revoke
              a provider connection promptly if you believe it has been compromised.
            </p>

            <h2>Your choices and rights</h2>
            <p>
              You can disconnect integrations in Settings, control browser notifications, and
              request access to, correction of, or deletion of your personal information. You
              can opt out of non-essential email communications using the instructions in those
              messages or by contacting us. We will respond to privacy requests within a
              reasonable period and as required by applicable law.
            </p>

            <h2>Children&apos;s privacy</h2>
            <p>
              Fezy is not directed to children under 13, and we do not knowingly collect their
              personal information. If you believe a child has provided personal information,
              contact us and we will take appropriate steps to remove it.
            </p>

            <h2>Changes to this policy</h2>
            <p>
              We may update this Privacy Policy as Fezy changes. The Last Updated date above
              identifies the current version. For material changes, we will provide notice when
              required by applicable law.
            </p>

            <h2>Contact</h2>
            <p>
              Privacy questions or data requests:<br />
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
