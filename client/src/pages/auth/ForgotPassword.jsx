import { useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";
import AuthLayout from "../../components/auth/AuthLayout";
import api from "../../services/api";

function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setLoading(true);
    try {
      const response = await api.post("/auth/forgot-password", { email });
      setSubmitted(true);
      toast.success(response.data.message || "If an account exists, a reset link has been sent.");
    } catch (error) {
      toast.error(error.response?.data?.message || "Could not send reset link. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout title="Forgot your password?" subtitle="Enter the email address linked to your BioArchive account.">
      {submitted ? (
        <div className="space-y-5">
          <div className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm leading-6 text-green-800 dark:border-green-900 dark:bg-green-950/30 dark:text-green-300">
            If an account exists for that email, a password reset link has been sent. Check your inbox and spam folder.
          </div>
          <Link to="/login" className="block text-center font-semibold text-indigo-600 hover:underline">Back to sign in</Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label htmlFor="reset-email" className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-300">Email address</label>
            <input
              id="reset-email"
              type="email"
              autoComplete="email"
              required
              maxLength={254}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-900 outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>
          <button disabled={loading} type="submit" className="w-full rounded-xl bg-indigo-600 px-5 py-3 font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60">
            {loading ? "Sending..." : "Send reset link"}
          </button>
          <p className="text-center text-sm text-slate-500 dark:text-slate-400"><Link to="/login" className="font-semibold text-indigo-600 hover:underline">Back to sign in</Link></p>
        </form>
      )}
    </AuthLayout>
  );
}

export default ForgotPassword;
