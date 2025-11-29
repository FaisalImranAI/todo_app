import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { supabase } from "../supabaseClient";

const viewTitles = {
  sign_in: "Welcome back",
  sign_up: "Create an account",
  reset_password: "Forgot your password?",
};

export function AuthPanel({ view, setView, onCodeVerified }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [resetCode, setResetCode] = useState("");
  const [resetStep, setResetStep] = useState("request"); // request -> verify
  const [signUpStep, setSignUpStep] = useState("form"); // form -> verify
  const [signUpCode, setSignUpCode] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setMessage("");
    setLoading(false);
    setPassword("");
    setConfirmPassword("");
    setFirstName("");
    setLastName("");
    setResetCode("");
    setSignUpCode("");
    if (view !== "reset_password") {
      setResetStep("request");
    }
    if (view !== "sign_up") {
      setSignUpStep("form");
    }
  }, [view]);

  const handleError = (error) => {
    console.error(error);
    setMessage(error.message);
  };

  const handleSignIn = async (event) => {
    event.preventDefault();
    setMessage("");
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    setLoading(false);
    if (error) {
      handleError(error);
    } else {
      setMessage("Signed in! Redirecting...");
    }
  };

  const handleSignUp = async (event) => {
    event.preventDefault();
    if (!firstName.trim()) {
      setMessage("First name is required.");
      return;
    }
    if (!lastName.trim()) {
      setMessage("Last name is required.");
      return;
    }
    if (password !== confirmPassword) {
      setMessage("Passwords do not match.");
      return;
    }
    setMessage("");
    setLoading(true);
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          first_name: firstName.trim(),
          last_name: lastName.trim(),
          full_name: `${firstName.trim()} ${lastName.trim()}`.trim(),
        },
        emailRedirectTo: window.location.origin,
      },
    });
    setLoading(false);
    if (error) {
      handleError(error);
    } else {
      setMessage(
        "We emailed you a confirmation email. Use the 8-digit code or click the link to continue. The link will also auto-login when you return here.",
      );
      setSignUpStep("verify");
    }
  };

  const handleReset = async (event) => {
    event.preventDefault();
    setMessage("");
    setLoading(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin,
    });
    setLoading(false);
    if (error) {
      handleError(error);
    } else {
      setMessage("Check your email for the 8-digit code.");
      setResetStep("verify");
    }
  };

  const handleVerifySignUp = async (event) => {
    event.preventDefault();
    setMessage("");
    setLoading(true);
    const { error } = await supabase.auth.verifyOtp({
      email,
      token: signUpCode,
      type: "signup",
    });
    setLoading(false);
    if (error) {
      handleError(error);
    } else {
      setMessage("Email confirmed! You can now sign in.");
      setSignUpStep("form");
      setSignUpCode("");
      setView("sign_in");
    }
  };

  const handleVerifyCode = async (event) => {
    event.preventDefault();
    setMessage("");
    setLoading(true);
    const { data, error } = await supabase.auth.verifyOtp({
      email,
      token: resetCode,
      type: "recovery",
    });
    setLoading(false);
    if (error) {
      handleError(error);
    } else {
      setMessage("Code verified. Please set a new password.");
      onCodeVerified?.(data?.session || null);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-10 bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 text-white">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md rounded-3xl bg-white/10 p-8 shadow-2xl backdrop-blur"
      >
        <h2 className="text-3xl font-semibold text-white">{viewTitles[view]}</h2>
        <p className="text-sm text-slate-300 mt-2">
          {view === "sign_in" &&
            "Sign in to access your personal todo board."}
          {view === "sign_up" &&
            "Create an account to sync tasks securely in Supabase."}
          {view === "reset_password" &&
            "Enter your account email to get a verification code."}
        </p>

        <div className="mt-6 space-y-4">
          {view === "sign_in" ||
          (view === "sign_up" && signUpStep === "form") ? (
            <>
              <label className="flex flex-col text-sm font-medium text-slate-200 gap-2">
                Email
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  className="rounded-2xl border border-white/20 bg-white/10 px-4 py-3 text-white placeholder:text-slate-400 focus:border-electric focus:outline-none"
                  disabled={view === "sign_up" && signUpStep === "verify"}
                />
              </label>
              {view === "sign_up" && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <label className="flex flex-col text-sm font-medium text-slate-200 gap-2">
                    First name
                    <input
                      type="text"
                      required
                      value={firstName}
                      onChange={(event) => setFirstName(event.target.value)}
                      className="rounded-2xl border border-white/20 bg-white/10 px-4 py-3 text-white placeholder:text-slate-400 focus:border-electric focus:outline-none"
                    />
                  </label>
                  <label className="flex flex-col text-sm font-medium text-slate-200 gap-2">
                    Last name
                    <input
                      type="text"
                      required
                      value={lastName}
                      onChange={(event) => setLastName(event.target.value)}
                      className="rounded-2xl border border-white/20 bg-white/10 px-4 py-3 text-white placeholder:text-slate-400 focus:border-electric focus:outline-none"
                    />
                  </label>
                </div>
              )}
              <label className="flex flex-col text-sm font-medium text-slate-200 gap-2">
                Password
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="rounded-2xl border border-white/20 bg-white/10 px-4 py-3 text-white placeholder:text-slate-400 focus:border-electric focus:outline-none"
                />
              </label>
              {view === "sign_up" && (
                <label className="flex flex-col text-sm font-medium text-slate-200 gap-2">
                  Confirm password
                  <input
                    type="password"
                    required
                    value={confirmPassword}
                    onChange={(event) =>
                      setConfirmPassword(event.target.value)
                    }
                    className="rounded-2xl border border-white/20 bg-white/10 px-4 py-3 text-white placeholder:text-slate-400 focus:border-electric focus:outline-none"
                  />
                </label>
              )}
            </>
          ) : view === "sign_up" && signUpStep === "verify" ? (
            <>
              <p className="text-sm text-slate-300">
                Enter the confirmation code we emailed to {email}.
              </p>
              <p className="text-xs text-slate-400">
                The email includes a code and a link—paste the 8-digit code here, or click the link and we will auto-complete when you return.
              </p>
              <label className="flex flex-col text-sm font-medium text-slate-200 gap-2">
                Confirmation code
                <input
                  type="text"
                  required
                  value={signUpCode}
                  onChange={(event) => setSignUpCode(event.target.value)}
                  placeholder="Enter 8-digit code"
                  className="rounded-2xl border border-white/20 bg-white/10 px-4 py-3 text-white placeholder:text-slate-400 focus:border-electric focus:outline-none"
                />
              </label>
            </>
          ) : (
            <>
              <label className="flex flex-col text-sm font-medium text-slate-200 gap-2">
                Email
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  disabled={resetStep === "verify"}
                  className="rounded-2xl border border-white/20 bg-white/10 px-4 py-3 text-white placeholder:text-slate-400 focus:border-electric focus:outline-none disabled:opacity-60"
                />
              </label>
              {resetStep === "verify" && (
                <label className="flex flex-col text-sm font-medium text-slate-200 gap-2">
                  Verification code
                  <input
                    type="text"
                    required
                    value={resetCode}
                    onChange={(event) => setResetCode(event.target.value)}
                    placeholder="Enter 8-digit code"
                    className="rounded-2xl border border-white/20 bg-white/10 px-4 py-3 text-white placeholder:text-slate-400 focus:border-electric focus:outline-none"
                  />
                </label>
              )}
            </>
          )}
        </div>

        {message ? (
          <p className="mt-4 text-sm text-slate-200">{message}</p>
        ) : null}

        <div className="mt-6 space-y-3">
          {view === "sign_in" && (
            <button
              onClick={handleSignIn}
              className="w-full btn-primary"
              disabled={loading}
            >
              {loading ? "Signing in..." : "Sign in"}
            </button>
          )}
          {view === "sign_up" &&
            (signUpStep === "form" ? (
              <button
                onClick={handleSignUp}
                className="w-full btn-primary"
                disabled={loading}
              >
                {loading ? "Creating account..." : "Sign up"}
              </button>
            ) : (
              <button
                onClick={handleVerifySignUp}
                className="w-full btn-primary"
                disabled={loading}
              >
                {loading ? "Verifying..." : "Verify code"}
              </button>
            ))}
          {view === "reset_password" && (
            <>
              {resetStep === "request" ? (
                <button
                  onClick={handleReset}
                  className="w-full btn-primary"
                  disabled={loading}
                >
                  {loading ? "Sending code..." : "Send code"}
                </button>
              ) : (
                <button
                  onClick={handleVerifyCode}
                  className="w-full btn-primary"
                  disabled={loading}
                >
                  {loading ? "Verifying..." : "Verify code"}
                </button>
              )}
            </>
          )}
        </div>

        <div className="mt-6 flex flex-col gap-2 text-sm text-slate-300">
          {view !== "sign_in" && (
            <button
              type="button"
              onClick={() => setView("sign_in")}
              className="text-left text-white/80 hover:text-white"
            >
              Already have an account? Sign in
            </button>
          )}
          {view !== "sign_up" && (
            <button
              type="button"
              onClick={() => setView("sign_up")}
              className="text-left text-white/80 hover:text-white"
            >
              Need an account? Sign up
            </button>
          )}
          {view !== "reset_password" && (
            <button
              type="button"
              onClick={() => setView("reset_password")}
              className="text-left text-white/80 hover:text-white"
            >
              Forgot password?
            </button>
          )}
        </div>
      </motion.div>
    </div>
  );
}

export default AuthPanel;
