import { useState } from "react";
import { motion } from "framer-motion";
import { supabase } from "../supabaseClient";

export default function ResetPasswordPanel({ onComplete }) {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState(
    "Enter a new password to finish resetting your account.",
  );
  const [loading, setLoading] = useState(false);

  const handleResetPassword = async (event) => {
    event.preventDefault();
    if (password.length < 6) {
      setMessage("Password must be at least 6 characters long.");
      return;
    }
    if (password !== confirmPassword) {
      setMessage("Passwords do not match.");
      return;
    }
    setLoading(true);
    const { error } = await supabase.auth.updateUser({ password });
    setLoading(false);
    if (error) {
      setMessage(error.message);
    } else {
      setMessage("Password updated! Please log in with your new password.");
      await supabase.auth.signOut();
      onComplete?.();
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-10 bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 text-white">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md rounded-3xl bg-white/10 p-8 shadow-2xl backdrop-blur"
      >
        <h2 className="text-3xl font-semibold text-white">Reset password</h2>
        <p className="text-sm text-slate-300 mt-2">{message}</p>
        <form onSubmit={handleResetPassword} className="mt-6 space-y-4">
          <label className="flex flex-col text-sm font-medium text-slate-200 gap-2">
            New password
            <input
              type="password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="rounded-2xl border border-white/20 bg-white/10 px-4 py-3 text-white placeholder:text-slate-400 focus:border-electric focus:outline-none"
            />
          </label>
          <label className="flex flex-col text-sm font-medium text-slate-200 gap-2">
            Confirm new password
            <input
              type="password"
              required
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              className="rounded-2xl border border-white/20 bg-white/10 px-4 py-3 text-white placeholder:text-slate-400 focus:border-electric focus:outline-none"
            />
          </label>
          <button type="submit" className="w-full btn-primary" disabled={loading}>
            {loading ? "Updating..." : "Update password"}
          </button>
        </form>
      </motion.div>
    </div>
  );
}
