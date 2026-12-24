import Image from "next/image";
import Link from "next/link";
import { FaInstagram, FaLinkedinIn } from "react-icons/fa6";
import { MdMailOutline } from "react-icons/md";

/**
 * Landing footer. "Fezy" at the bottom is pressed into the
 * footer surface, and the footer's bottom edge cuts it in half. An SVG filter
 * reads the letters' alpha, paints them a shade
 * darker than the face, throws shadow inside the top edges, light inside the
 * bottom ones, and a thin lit lip just below — so they read as debossed.
 */
export function PressedFooter(): JSX.Element {
  const year = new Date().getFullYear();

  return (
    <footer className="fz-footer">
      <div className="fz-footer__grid">
        <div className="fz-footer__brand">
          <Image
            src="/fezyblackwhite.png"
            alt=""
            width={520}
            height={461}
            className="fz-footer__mascot"
            sizes="56px"
          />
          <div>
            <p className="fz-footer__tag">
              The marketing buddy
              <br />
              you text.
            </p>
            <p className="fz-footer__copy">© {year} Fezy</p>
          </div>
        </div>

        <nav className="fz-footer__col" aria-label="Product">
          <h3>Product</h3>
          <ul>
            <li><Link href="/signup">Get started</Link></li>
            <li><Link href="/login">Log in</Link></li>
            <li><Link href="/suggest-skill">Suggest an idea</Link></li>
          </ul>
        </nav>

        <nav className="fz-footer__col" aria-label="Company">
          <h3>Company</h3>
          <ul>
            <li><Link href="/manifesto">Manifesto</Link></li>
            <li><Link href="/terms">Terms</Link></li>
            <li><Link href="/privacy">Privacy</Link></li>
          </ul>
        </nav>

        <div className="fz-footer__col">
          <h3>Say hi</h3>
          <div className="fz-footer__socials">
            <a href="https://www.instagram.com/usemuse.dev/" aria-label="Instagram">
              <FaInstagram size={16} />
            </a>
            <a href="https://www.linkedin.com/company/usemuseai/" aria-label="LinkedIn">
              <FaLinkedinIn size={16} />
            </a>
            <a href="mailto:faiz@usemuse.dev" aria-label="Email">
              <MdMailOutline size={17} />
            </a>
          </div>
        </div>
      </div>

      <svg
        className="fz-footer__stamp"
        viewBox="0 22 466 112"
        role="img"
        aria-label="Fezy"
      >
        <defs>
          <filter
            id="fz-press"
            filterUnits="userSpaceOnUse"
            x="-20"
            y="-20"
            width="780"
            height="340"
            colorInterpolationFilters="sRGB"
          >
            {/* the recessed floor, a shade darker than the face */}
            <feFlood style={{ floodColor: "var(--fz-press-floor)" }} result="floorColor" />
            <feComposite in="floorColor" in2="SourceAlpha" operator="in" result="floor" />

            {/* shadow cast inside the top edges */}
            <feOffset in="SourceAlpha" dy="6" result="dn" />
            <feGaussianBlur in="dn" stdDeviation="3.4" result="dnb" />
            <feComposite in="SourceAlpha" in2="dnb" operator="out" result="top" />
            <feFlood style={{ floodColor: "var(--fz-press-lo)" }} floodOpacity="0.9" />
            <feComposite in2="top" operator="in" result="dark" />

            {/* light caught inside the bottom edges */}
            <feOffset in="SourceAlpha" dy="-4" result="up" />
            <feGaussianBlur in="up" stdDeviation="2.2" result="upb" />
            <feComposite in="SourceAlpha" in2="upb" operator="out" result="bot" />
            <feFlood style={{ floodColor: "var(--fz-press-hi)" }} floodOpacity="0.95" />
            <feComposite in2="bot" operator="in" result="light" />

            {/* a thin lit lip just under the cut */}
            <feOffset in="SourceAlpha" dy="2" result="lp" />
            <feComposite in="lp" in2="SourceAlpha" operator="out" result="lipa" />
            <feFlood style={{ floodColor: "var(--fz-press-hi)" }} floodOpacity="1" />
            <feComposite in2="lipa" operator="in" result="lip" />

            <feMerge>
              <feMergeNode in="lip" />
              <feMergeNode in="floor" />
              <feMergeNode in="dark" />
              <feMergeNode in="light" />
            </feMerge>
          </filter>
        </defs>

        <g filter="url(#fz-press)">
          <text
            x="4"
            y="212"
            className="fz-footer__stamp-word"
          >
            Fezy
          </text>
        </g>
      </svg>
    </footer>
  );
}
