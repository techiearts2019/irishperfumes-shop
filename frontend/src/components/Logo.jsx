export const LOGO_URL = "https://customer-assets-v7afamib.emergentagent.net/job_irishperfumes-shop--2z9fcx6e/artifacts/8f6b0b19f21f1537_logo-irish.webp";

export const Logo = ({ className = "h-10 sm:h-14" }) => (
  <img src={LOGO_URL} alt="Irish Perfumes" className={`${className} w-auto object-contain`} data-testid="brand-logo" />
);
