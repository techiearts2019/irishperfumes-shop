import { useSearchParams } from "react-router-dom";
import { SignIn, SignUp } from "@clerk/react";
import { LogoMark } from "@/components/Logo";

const Shell = ({ children }) => (
  <div className="min-h-[70vh] flex flex-col items-center justify-center px-4 py-16 gap-6" data-testid="auth-page">
    <LogoMark className="w-12 h-12" />
    {children}
  </div>
);

const useNext = () => {
  const [params] = useSearchParams();
  const next = params.get("next");
  return next && next.startsWith("/") ? next : undefined;
};

export const SignInPage = () => {
  const next = useNext();
  return (
    <Shell>
      <SignIn routing="path" path="/sign-in" signUpUrl="/sign-up" withSignUp forceRedirectUrl={next} signUpForceRedirectUrl={next} />
    </Shell>
  );
};

export const SignUpPage = () => {
  const next = useNext();
  return (
    <Shell>
      <SignUp routing="path" path="/sign-up" signInUrl="/sign-in" forceRedirectUrl={next} signInForceRedirectUrl={next} />
    </Shell>
  );
};
